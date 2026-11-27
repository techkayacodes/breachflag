import type { Check, Finding, LockPackage, SourceFile } from "../types";
import { anyIn, at, code, findIn, hasDep } from "./helpers";

// Security checks beyond secrets and database rules.

export const AUTH_SIGNALS = new RegExp(
  [
    String.raw`\b(getUser|getSession|getClaims|getServerSession|currentUser|requireAuth|withAuth|verifyIdToken|verifyToken|jwtVerify|clerkClient|getAuth|validateRequest|isAuthenticated|ensureAuth)\b`,
    String.raw`\bauth\(\s*\)`,
    String.raw`\bjwt\.verify\b`,
    String.raw`\b(get|require|verify|check|ensure|validate)\w*(User|Session|Profile|Auth|Account)\w*\(`,
    String.raw`authorization|x-api-key|constructEvent|x-hub-signature|CRON_SECRET|verifyWebhook|svix|passport\.authenticate`,
  ].join("|"),
  "i",
);
const DATA_SIGNALS =
  /\b(supabase\s*\.\s*(from|rpc|storage)|prisma\.\w+\.|drizzle|db\s*\.\s*(select|insert|update|delete|query|execute)|\.from\([^)]*\)\s*\.\s*(select|insert|update|delete|upsert)|sql`|mongoose|firestore|getDocs?\(|collection\(|chat\.completions\.create|messages\.create|generateText\(|streamText\(|generateObject\(|streamObject\()/i;
const PUBLIC_ROUTE = /(webhook|callback|health|status|og|sitemap|robots|cron|public|auth\/)/i;

export const RATE_LIMIT_SIGNALS =
  /\b(ratelimit|rate-limit|rateLimit|RateLimiter|limiter|throttle|@upstash\/ratelimit|express-rate-limit|slowDown|turnstile|hcaptcha|recaptcha|arcjet)\b/i;

export function isHandler(f: SourceFile): boolean {
  if (/(^|\/)app\/.*\/route\.[cm]?[jt]s$/.test(f.path)) return true;
  if (/(^|\/)pages\/api\//.test(f.path)) return true;
  if (/(^|\/)supabase\/functions\/[^/]+\/index\.[jt]s$/.test(f.path)) return true;
  if (/(^|\/)(netlify|api)\/functions?\//.test(f.path)) return true;
  return /\b(app|router)\.(get|post|put|patch|delete)\(\s*["'`]\//.test(f.content);
}

export const securityExtraCheck: Check = {
  name: "security-extra",
  ids: ["SEC-03", "SEC-07", "SEC-13", "SEC-16", "SEC-20", "SEC-23", "SUP-04"],
  async run(ctx) {
    const findings: Finding[] = [];
    const files = code(ctx);
    const handlers = files.filter(isHandler);

    // SEC-03: server endpoints that read or change data with no sign-in check.
    const open = handlers.filter(
      (f) => !PUBLIC_ROUTE.test(f.path) && DATA_SIGNALS.test(f.content) && !AUTH_SIGNALS.test(f.content),
    );
    if (open.length > 0) {
      findings.push({
        checkId: "SEC-03",
        severity: "high",
        title: `${open.length} API endpoint${open.length === 1 ? "" : "s"} with no sign-in check`,
        detail: `These server endpoints read or change data, but we found no check of who is calling them: ${open
          .slice(0, 5)
          .map((f) => f.path)
          .join(", ")}${open.length > 5 ? " and more" : ""}. Anyone who finds the address could call them. If an endpoint is meant to be public, you can ignore it.`,
        fix: "Check the user's session at the start of each endpoint and return 401 if they aren't signed in. Then check the data they ask for belongs to them.",
        file: open[0].path,
      });
    }

    // SEC-07: own password sign-in with no rate limit or captcha.
    const ownPasswordAuth =
      hasDep(ctx, "bcrypt", "bcryptjs", "argon2", "passport-local", "lucia") ||
      anyIn(files, /CredentialsProvider|Credentials\(\{|bcrypt\.compare|argon2\.verify/);
    if (ownPasswordAuth && !anyIn(files, RATE_LIMIT_SIGNALS) && !hasDep(ctx, /rate-?limit/i)) {
      findings.push({
        checkId: "SEC-07",
        severity: "med",
        title: "No rate limit on sign-in",
        detail:
          "The app checks passwords itself, but we found no rate limit, lockout or captcha. Attackers can try thousands of passwords against an account.",
        fix: "Limit sign-in, sign-up and password reset attempts per IP and per account (for example with @upstash/ratelimit), or add a captcha after a few failures.",
      });
    }

    // SEC-13: uploads with no size or type limits, or public storage buckets.
    const multer = findIn(files, /\bmulter\(\s*(\{[^}]*\})?\s*\)/);
    if (multer && !/limits|fileFilter/.test(multer.match)) {
      findings.push(
        at(
          {
            checkId: "SEC-13",
            severity: "high",
            title: "File uploads have no size or type limit",
            detail:
              "Uploads are accepted with no limit on file size or type, so anyone can fill your storage or upload files that run in other people's browsers.",
            fix: "Set limits.fileSize and a fileFilter that only allows the types you need. Store uploads outside the public web folder.",
          },
          multer,
        ),
      );
    }
    const publicBucket =
      findIn(
        ctx.files.filter((f) => f.path.endsWith(".sql")),
        /insert\s+into\s+storage\.buckets[\s\S]{0,200}?\btrue\b/i,
      ) ?? findIn(files, /createBucket\([^)]*public\s*:\s*true/);
    if (publicBucket && !/(avatar|profile|logo|public|asset|brand|og[-_]?image|thumbnail)/i.test(publicBucket.match)) {
      findings.push(
        at(
          {
            checkId: "SEC-13",
            severity: "high",
            title: "Storage bucket is public",
            detail:
              "A storage bucket is created as public, so anyone with a file's address can download it. That's fine for logos, but not for anything users upload about themselves.",
            fix: "Make the bucket private and give users signed URLs that expire, or add storage policies so people can only read their own files.",
          },
          publicBucket,
        ),
      );
    }

    // SEC-16: dependencies with known vulnerabilities (OSV database).
    if (ctx.options.network && ctx.lockPackages.length > 0) {
      const vulnerable = await queryOsv(
        ctx.lockPackages.filter((p) => !p.dev),
        ctx.options.fetch ?? fetch,
      );
      const malicious = vulnerable.filter((v) => v.ids.some((id) => id.startsWith("MAL-")));
      if (malicious.length > 0) {
        findings.push({
          checkId: "SUP-04",
          severity: "high",
          title: `${malicious.length} package${malicious.length === 1 ? "" : "s"} flagged as malicious`,
          detail: `These packages are listed as malware in the public OSV database: ${malicious.map((v) => `${v.name}@${v.version}`).join(", ")}. Malicious packages usually steal keys or tokens when they're installed.`,
          fix: "Remove them now, rotate every key the machine or build server could reach, and check how they got in (often a mistyped or AI-invented package name).",
          evidence: malicious[0].ids.find((id) => id.startsWith("MAL-")),
        });
      }
      if (vulnerable.length > 0) {
        findings.push({
          checkId: "SEC-16",
          severity: "med",
          title: `${vulnerable.length} package${vulnerable.length === 1 ? "" : "s"} with known vulnerabilities`,
          detail: `These packages your app ships have published security advisories: ${vulnerable
            .slice(0, 8)
            .map((v) => `${v.name}@${v.version}`)
            .join(", ")}${vulnerable.length > 8 ? " and more" : ""}.`,
          fix: "Run npm audit fix, or update these packages to a fixed version. Turn on Dependabot or Renovate so you hear about new ones.",
          evidence: vulnerable
            .slice(0, 3)
            .map((v) => v.ids[0])
            .join(", "),
        });
      }
    }

    // SEC-20: messages that reveal whether an email has an account.
    const authFiles = files.filter((f) => /(log-?in|sign-?in|sign-?up|register|auth|forgot|reset|password)/i.test(f.path));
    const enumeration = findIn(
      authFiles,
      /["'`>]\s*(user not found|no (user|account) (found )?with (that|this) email|(this )?email (address )?(is )?(not registered|doesn'?t exist|does not exist)|incorrect password for)/i,
    );
    if (enumeration) {
      findings.push(
        at(
          {
            checkId: "SEC-20",
            severity: "med",
            title: "Sign-in messages reveal who has an account",
            detail:
              "An error message tells people whether an email address has an account. Attackers use this to build lists of your users before guessing passwords.",
            fix: 'Use one message for every failure, such as "Email or password is incorrect", and "If an account exists, we\'ve sent a link" for password resets.',
          },
          enumeration,
        ),
      );
    }

    // SEC-23: AI calls with no rate or spend limit.
    const aiCall = findIn(
      files.filter((f) => !/["']use client["']/.test(f.content)),
      /\b(openai\.(chat\.completions|responses|completions)\.create|anthropic\.messages\.create|generateText\(|streamText\(|generateObject\(|streamObject\()/,
    );
    if (aiCall && !anyIn(files, RATE_LIMIT_SIGNALS) && !hasDep(ctx, /rate-?limit/i)) {
      findings.push(
        at(
          {
            checkId: "SEC-23",
            severity: "med",
            title: "No limit on AI usage",
            detail:
              "Your app calls an AI model, but we found no rate or spend limit. One person, or a bot, can run up a large bill or use your app as a free AI service.",
            fix: "Limit AI requests per user per minute and per day, require sign-in for AI features, and set a monthly spend cap in your AI provider's dashboard.",
          },
          aiCall,
        ),
      );
    }

    return findings;
  },
};

type OsvHit = { name: string; version: string; ids: string[] };

async function queryOsv(packages: LockPackage[], fetchFn: typeof fetch): Promise<OsvHit[]> {
  const unique = [...new Map(packages.map((p) => [`${p.name}@${p.version}`, p])).values()].slice(0, 1000);
  if (unique.length === 0) return [];
  const res = await fetchFn("https://api.osv.dev/v1/querybatch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      queries: unique.map((p) => ({ package: { name: p.name, ecosystem: "npm" }, version: p.version })),
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: { vulns?: { id: string }[] }[] };
  const hits: OsvHit[] = [];
  (data.results ?? []).forEach((r, i) => {
    if (r.vulns && r.vulns.length > 0) {
      hits.push({ name: unique[i].name, version: unique[i].version, ids: r.vulns.map((v) => v.id) });
    }
  });
  return hits;
}
