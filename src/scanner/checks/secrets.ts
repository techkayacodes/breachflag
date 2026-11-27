import { isLikelyClientFile, lineOf, redact } from "../files";
import type { Check, Finding } from "../types";

type SecretPattern = { name: string; regex: RegExp; severity: "high" | "med" | "low" };

export const SECRET_PATTERNS: SecretPattern[] = [
  { name: "Stripe live secret key", regex: /\b[rs]k_live_[0-9a-zA-Z]{16,}\b/g, severity: "high" },
  { name: "Stripe test secret key", regex: /\b[rs]k_test_[0-9a-zA-Z]{16,}\b/g, severity: "med" },
  { name: "Anthropic API key", regex: /\bsk-ant-[A-Za-z0-9_-]{20,}/g, severity: "high" },
  { name: "OpenAI API key", regex: /\bsk-(?!ant-)(?:proj-|svcacct-)?[A-Za-z0-9_-]{20,}/g, severity: "high" },
  { name: "Supabase secret key", regex: /\bsb_secret_[A-Za-z0-9_-]{10,}/g, severity: "high" },
  { name: "AWS access key", regex: /\bAKIA[0-9A-Z]{16}\b/g, severity: "high" },
  { name: "GitHub token", regex: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{40,})\b/g, severity: "high" },
  { name: "Private key", regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, severity: "high" },
];

export const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;

const CLIENT_SECRET_ENV =
  /\b(?:NEXT_PUBLIC_|VITE_|REACT_APP_|EXPO_PUBLIC_|PUBLIC_)[A-Z0-9_]*(?:SECRET|SERVICE_ROLE|PRIVATE_KEY|STRIPE_SK|PASSWORD|(?:OPENAI|ANTHROPIC|GEMINI|GROQ|MISTRAL|REPLICATE|RESEND|SENDGRID|TWILIO|ELEVENLABS|PERPLEXITY|OPENROUTER)_?(?:API_)?(?:KEY|TOKEN))[A-Z0-9_]*/g;

const EXAMPLE_FILE = /\.env(\.[\w-]+)*\.(example|sample|template|dist)$|(^|\/)example\.env$/i;

export function decodeJwtRole(segment: string): string | undefined {
  try {
    const json = Buffer.from(segment.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const payload = JSON.parse(json);
    // Supabase's local development keys are public and only work on your own machine.
    if (payload.iss === "supabase-demo") return undefined;
    return payload.role;
  } catch {
    return undefined;
  }
}

const FIX_SECRET =
  "Revoke this key with the provider now and create a new one, as anyone who has seen the code can use it. Store the new key in your host's environment variables (server side only) and remove it from the code. If the repository was ever public, treat the old key as leaked.";

export const secretsCheck: Check = {
  name: "secrets",
  ids: ["SEC-02", "KEY-04", "KEY-06", "KEY-07"],
  run(ctx) {
    const findings: Finding[] = [];
    const seen = new Set<string>();

    for (const file of ctx.files) {
      if (EXAMPLE_FILE.test(file.path)) continue;

      for (const p of SECRET_PATTERNS) {
        for (const m of file.content.matchAll(p.regex)) {
          const key = `${p.name}:${m[0]}`;
          if (seen.has(key)) continue;
          seen.add(key);
          findings.push({
            checkId: "SEC-02",
            severity: p.severity,
            title: `${p.name} in the code`,
            detail: `A ${p.name.toLowerCase()} is written directly into ${file.path}. Anyone with access to the code${isLikelyClientFile(file) ? ", or anyone visiting the app, since this file is sent to the browser," : ""} can use it.`,
            fix: FIX_SECRET,
            file: file.path,
            line: lineOf(file.content, m.index ?? 0),
            evidence: redact(m[0]),
          });
        }
      }

      for (const m of file.content.matchAll(JWT)) {
        if (decodeJwtRole(m[1]) !== "service_role") continue;
        const key = `jwt:${m[0]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({
          checkId: isLikelyClientFile(file) ? "KEY-06" : "SEC-02",
          severity: "high",
          title: isLikelyClientFile(file) ? "Supabase admin key in code sent to the browser" : "Supabase service role key in the code",
          detail: `The Supabase service role key in ${file.path} bypasses all database security rules. Anyone who has it can read, change or delete every row.`,
          fix: FIX_SECRET,
          file: file.path,
          line: lineOf(file.content, m.index ?? 0),
          evidence: redact(m[0]),
        });
      }

      for (const m of file.content.matchAll(CLIENT_SECRET_ENV)) {
        const key = `env:${file.path}:${m[0]}`;
        if (seen.has(key)) continue;
        seen.add(key);
        findings.push({
          checkId: "KEY-04",
          severity: "high",
          title: "Secret exposed to the browser through a public variable",
          detail: `${m[0]} uses a public prefix, so its value is built into the code sent to every visitor's browser. The name suggests it holds a secret.`,
          fix: "Rename the variable without the public prefix and only read it in server code (an API route, server action or edge function). If the value was already deployed, revoke and replace it.",
          file: file.path,
          line: lineOf(file.content, m.index ?? 0),
          evidence: m[0],
        });
      }
    }

    for (const file of ctx.files) {
      const name = file.path.split("/").pop() ?? "";
      if (!/^\.env(\.[a-z]+)?$/i.test(name) || EXAMPLE_FILE.test(file.path)) continue;
      const hasValues = /^\s*[A-Z0-9_]+\s*=\s*\S+/m.test(file.content);
      if (!hasValues) continue;
      findings.push({
        checkId: "KEY-07",
        severity: "high",
        title: "Environment file committed to the repository",
        detail: `${file.path} contains settings with values and is stored in the repository. These files usually hold passwords and API keys.`,
        fix: "Delete the file from the repository, add it to .gitignore, and move the values to your host's environment settings. Revoke any keys it contained, as they remain in the repository history.",
        file: file.path,
      });
    }

    return findings;
  },
};
