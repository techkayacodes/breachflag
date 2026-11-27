import "server-only";
import { createHmac, createSign, timingSafeEqual } from "node:crypto";

// Talks to GitHub as the BreachFlag GitHub App. No extra packages: the app
// signs a short-lived token with its private key, then swaps it for a token
// scoped to one customer's installation.

const API = "https://api.github.com";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export function appSlug(): string {
  return env("GITHUB_APP_SLUG");
}

function privateKey(): string {
  // Accept the key pasted with real line breaks or with \n written out.
  return env("GITHUB_APP_PRIVATE_KEY").replace(/\\n/g, "\n").trim();
}

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

/** A 9-minute token that proves we are the app. */
export function appJwt(now = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64url(
    JSON.stringify({ iat: now - 60, exp: now + 9 * 60, iss: env("GITHUB_APP_ID") }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  return `${header}.${payload}.${base64url(signer.sign(privateKey()))}`;
}

async function github<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "BreachFlag",
      ...init.headers,
    },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new GitHubError(res.status, `GitHub ${init.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export type Installation = {
  id: number;
  account: { id: number; login: string; type: "User" | "Organization" } | null;
  suspended_at: string | null;
  permissions?: Record<string, string>;
};

/** True when the installation lets BreachFlag open pull requests. */
export function canOpenPullRequests(i: Installation): boolean {
  return i.permissions?.contents === "write" && i.permissions?.pull_requests === "write";
}

export function getInstallation(installationId: number): Promise<Installation> {
  return github<Installation>(`/app/installations/${installationId}`, appJwt());
}

export async function installationToken(installationId: number): Promise<string> {
  const data = await github<{ token: string }>(
    `/app/installations/${installationId}/access_tokens`,
    appJwt(),
    { method: "POST" },
  );
  return data.token;
}

export type Repo = {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  pushed_at: string | null;
  html_url: string;
};

/** Repositories the customer chose to share with BreachFlag. */
export async function listInstallationRepos(installationId: number): Promise<Repo[]> {
  const token = await installationToken(installationId);
  const repos: Repo[] = [];
  for (let page = 1; page <= 10; page++) {
    const data = await github<{ repositories: Repo[]; total_count: number }>(
      `/installation/repositories?per_page=100&page=${page}`,
      token,
    );
    repos.push(...data.repositories);
    if (repos.length >= data.total_count || data.repositories.length === 0) break;
  }
  return repos.sort((a, b) => (b.pushed_at ?? "").localeCompare(a.pushed_at ?? ""));
}

/** Checks the X-Hub-Signature-256 header GitHub sends with every webhook. */
export function verifyWebhookSignature(body: string, signature: string | null): boolean {
  if (!signature?.startsWith("sha256=")) return false;
  const expected = Buffer.from(
    `sha256=${createHmac("sha256", env("GITHUB_WEBHOOK_SECRET")).update(body).digest("hex")}`,
  );
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Latest commit on the repository's default branch, using an installation token. */
export async function latestCommit(
  token: string,
  fullName: string,
): Promise<{ sha: string; branch: string }> {
  const repo = await github<{ default_branch: string }>(`/repos/${fullName}`, token);
  const ref = await github<{ sha: string }>(
    `/repos/${fullName}/commits/${encodeURIComponent(repo.default_branch)}`,
    token,
  );
  return { sha: ref.sha, branch: repo.default_branch };
}

/** Downloads a gzipped tarball of the repository at one commit. */
export async function downloadTarball(
  token: string,
  fullName: string,
  sha: string,
  maxBytes: number,
): Promise<Buffer> {
  const res = await fetch(`${API}/repos/${fullName}/tarball/${sha}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "BreachFlag",
    },
    redirect: "follow",
  });
  if (!res.ok || !res.body) {
    throw new GitHubError(res.status, `Download of ${fullName} failed: ${res.status}`);
  }
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    total += chunk.byteLength;
    if (total > maxBytes) throw new Error("REPO_TOO_LARGE");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Removes BreachFlag from a customer's GitHub account. */
export async function uninstall(installationId: number): Promise<void> {
  const res = await fetch(`${API}/app/installations/${installationId}`, {
    method: "DELETE",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${appJwt()}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "BreachFlag",
    },
  });
  if (!res.ok && res.status !== 404) {
    throw new GitHubError(res.status, `Uninstall failed: ${res.status}`);
  }
}

/**
 * Opens a pull request with the given file changes on a new branch from
 * baseSha, using the Git Data API (no clone needed). Returns the PR's URL.
 */
export async function openPullRequest(
  token: string,
  fullName: string,
  {
    baseSha,
    baseBranch,
    branch,
    title,
    body,
    message,
    changes,
  }: {
    baseSha: string;
    baseBranch: string;
    branch: string;
    title: string;
    body: string;
    message: string;
    changes: { path: string; content: string | null }[];
  },
): Promise<string> {
  const post = <T>(path: string, data: unknown) =>
    github<T>(`/repos/${fullName}${path}`, token, {
      method: "POST",
      body: JSON.stringify(data),
      headers: { "Content-Type": "application/json" },
    });
  const base = await github<{ tree: { sha: string } }>(`/repos/${fullName}/git/commits/${baseSha}`, token);
  const tree = await post<{ sha: string }>("/git/trees", {
    base_tree: base.tree.sha,
    tree: changes.map((c) =>
      c.content === null
        ? { path: c.path, mode: "100644", type: "blob", sha: null }
        : { path: c.path, mode: "100644", type: "blob", content: c.content },
    ),
  });
  const commit = await post<{ sha: string }>("/git/commits", { message, tree: tree.sha, parents: [baseSha] });
  await post("/git/refs", { ref: `refs/heads/${branch}`, sha: commit.sha });
  const pr = await post<{ html_url: string }>("/pulls", { title, head: branch, base: baseBranch, body });
  return pr.html_url;
}
