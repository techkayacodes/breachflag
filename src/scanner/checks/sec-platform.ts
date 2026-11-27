import type { Check, Finding } from "../types";
import { code, isTestPath } from "./helpers";
import { first, issue, serverFiles, uiFiles } from "./kit";
import { SECRET_PATTERNS } from "./secrets";
import { isHandler } from "./security-extra";

// Security: packages and build (SUP), site and hosting (HST) and monitoring (MON), read from code.

const LOCKFILES = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|bun\.lockb?|npm-shrinkwrap\.json)$/;
const HIDDEN_CHARS = /[​-‏‪-‮⁠-⁤⁦-⁩﻿\u{E0000}-\u{E007F}]/u;

export const secPlatformCheck: Check = {
  name: "sec-platform",
  ids: ["SUP-02", "SUP-07", "SUP-09", "SUP-10", "SUP-11", "HST-11", "HST-12", "HST-13", "HST-14", "HST-15", "HST-16", "MON-05", "MON-06", "MON-08"],
  coverage(ctx) {
    const ids = new Set(this.ids);
    if (!ctx.packageJson) ids.delete("SUP-02");
    if (!ctx.allPaths.some((p) => /\.github\/workflows\//.test(p))) ids.delete("SUP-07");
    if (!ctx.allPaths.some((p) => /(^|\/)Dockerfile$/.test(p))) ids.delete("SUP-11");
    if (!ctx.files.some((f) => /\.sql$/.test(f.path))) ids.delete("MON-08");
    return [...ids];
  },
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const server = serverFiles(ctx);

    // SUP-02: no lockfile, or versions left open.
    if (ctx.packageJson) {
      const deps = { ...(ctx.packageJson.dependencies ?? {}), ...(ctx.packageJson.devDependencies ?? {}) } as Record<string, string>;
      const open = Object.entries(deps).filter(([, v]) => /^(\*|latest|x|>=?\s*\d|)$/.test(String(v).trim()));
      const hasLock = ctx.allPaths.some((p) => LOCKFILES.test(p));
      if (!hasLock && Object.keys(deps).length) {
        out.push(issue("SUP-02", "No lockfile", "Without a lockfile, every build installs whatever versions are newest that day, so a compromised package update goes straight into your app.", "Commit package-lock.json (or your package manager's lockfile) and use npm ci in builds.", { path: "package.json" }));
      } else if (open.length) {
        out.push(issue("SUP-02", "Package versions left wide open", `${open.map(([n, v]) => `${n}@${v || "any"}`).slice(0, 5).join(", ")} accept any version, including a malicious future one.`, "Pin these to a version range (for example ^1.2.3).", { path: "package.json", evidence: open[0][0] }));
      }
    }
    // SUP-07: risky GitHub Actions.
    for (const f of ctx.files.filter((x) => /\.github\/workflows\/.*\.ya?ml$/.test(x.path))) {
      const prt = /pull_request_target/.test(f.content) && /ref\s*:\s*\$\{\{\s*github\.event\.pull_request\.head/.test(f.content);
      const writeAll = /permissions\s*:\s*write-all/.test(f.content);
      const injection = /run\s*:[^\n]*\$\{\{\s*github\.event\.(issue|pull_request|comment|review)\.[\w.]*(title|body|head_ref|name)\s*\}\}/.test(f.content);
      if (prt || writeAll || injection) {
        const what = prt ? "runs code from outside pull requests with your secrets available (pull_request_target)" : injection ? "puts pull request or issue text straight into a shell command" : "gives every job write access to your repository";
        out.push(issue("SUP-07", "Risky GitHub Actions workflow", `${f.path} ${what}. Attackers use this to steal secrets or push code.`, "Use pull_request instead of pull_request_target for untrusted code, set the minimum permissions per job, and pass event text through environment variables, not ${{ }} in run lines.", { path: f.path }));
        break;
      }
    }
    // SUP-09: developer tools shipped to production.
    const devtools = files.find((f) => /ReactQueryDevtools|@tanstack\/react-query-devtools|redux-devtools|<Devtools\b|why-did-you-render|graphiql/i.test(f.content) && !/NODE_ENV\s*[!=]==?\s*["'](development|production)["']|process\.env\.NODE_ENV|import\.meta\.env\.DEV|isDev/.test(f.content));
    if (devtools) {
      const m = /ReactQueryDevtools|react-query-devtools|redux-devtools|<Devtools\b|why-did-you-render|graphiql/i.exec(devtools.content)!;
      out.push(issue("SUP-09", "Developer tools shipped to visitors", "Debug panels in production show your app's data and internal state to anyone who opens them.", "Only load developer tools when NODE_ENV is development.", { file: devtools, index: m.index, match: m[0] }));
    }
    // SUP-10: AI coding tool config with secrets or hidden instructions.
    const aiCfg = ctx.files.filter((f) => /(^|\/)(\.cursorrules|\.windsurfrules|CLAUDE\.md|AGENTS\.md|GEMINI\.md|\.mcp\.json|\.cursor\/|\.claude\/|\.github\/copilot-instructions\.md|\.clinerules|\.roo\/)/i.test(f.path));
    const badCfg = aiCfg.find((f) => HIDDEN_CHARS.test(f.content) || SECRET_PATTERNS.some((p) => new RegExp(p.regex.source).test(f.content)) || /"(env|headers)"\s*:\s*\{[^}]*"[^"]*(KEY|TOKEN|SECRET)[^"]*"\s*:\s*"[A-Za-z0-9_-]{20,}"/.test(f.content));
    if (badCfg) {
      const hidden = HIDDEN_CHARS.test(badCfg.content);
      out.push(issue("SUP-10", hidden ? "Hidden characters in AI coding instructions" : "Key in AI coding tool settings", hidden ? `${badCfg.path} contains invisible characters. They're used to hide instructions that make AI coding tools add backdoors.` : `${badCfg.path} contains a token or key. These files are often shared and committed by accident.`, hidden ? "Open the file in an editor that shows hidden characters, remove them, and check what the instructions say." : "Revoke the key, move it to environment variables, and reference it by name in the settings file.", { path: badCfg.path }));
    }
    // SUP-11: container runs as root or on an old base.
    const docker = ctx.files.find((f) => /(^|\/)Dockerfile$/.test(f.path));
    if (docker) {
      const root = !/^\s*USER\s+(?!root\b)\S+/m.test(docker.content);
      const old = /^\s*FROM\s+\S*(node:(1[0-8]|[0-9])\b|python:(2|3\.[0-8])\b|:latest\b)/m.exec(docker.content);
      if (root || old) {
        out.push(issue("SUP-11", old ? "Container uses an outdated or floating base image" : "Container runs as root", old ? `${old[0].trim()} no longer gets security updates, or changes under you without notice.` : "If anything in the app is exploited, the attacker gets full control of the container.", old ? "Use a supported, pinned base image (for example node:22-slim)." : "Add a USER line (for example USER node) before the start command.", { path: docker.path, evidence: old?.[0].trim() }));
      }
    }

    // HST-11: file paths from the request.
    const traversal = first(server, /(readFile|readFileSync|createReadStream|sendFile|path\.(join|resolve))\([^)]*(req\.(query|params|body)|params\.|searchParams\.get|body\.)/);
    if (traversal && !/normalize|startsWith\(|basename\(|\.\.\//.test(traversal.file.content)) {
      out.push(issue("HST-11", "Files read from a path the visitor controls", "The server opens a file using part of the request, so a visitor can ask for ../../.env or other files they shouldn't see.", "Use path.basename on the input, check it against a list, and make sure the final path stays inside the intended folder.", traversal));
    }
    // HST-12: user input into commands, eval or unsafe loading.
    const cmd = first(server, /\b(exec|execSync|spawn|spawnSync)\(\s*`[^`]*\$\{|\beval\(\s*(req|body|input|params|data)|new Function\([^)]*(req|body|input)|vm\.runIn\w*Context\([^)]*(req|body|input)|yaml\.load\((?![^)]*SAFE)|unserialize\(|pickle\.loads|node-serialize/);
    if (cmd) {
      out.push(issue("HST-12", "Visitor input can run as code or a command", "Request data reaches a shell command, eval or an unsafe data loader, which can let an attacker run their own code on your server.", "Never build commands or code from user input. Pass arguments as an array (execFile), and use safe parsers.", cmd));
    }
    // HST-13: admin tools or API docs left open.
    const docs = files.find((f) => /swagger-ui|redoc|@scalar|graphiql|bull-board|@bull-board|prisma studio|adminjs|react-admin/i.test(f.content) && isHandler(f) && !/auth|session|admin|password|basicAuth/i.test(f.content.replace(/adminjs|react-admin|bull-board/gi, "")));
    if (docs) {
      out.push(issue("HST-13", "Admin tool or API docs open to the public", `${docs.path} serves an admin dashboard or interactive API docs with no sign-in.`, "Put it behind sign-in (or basic auth) or turn it off in production.", { file: docs, index: 0 }));
    }
    // HST-14: private paths listed in robots.txt.
    const robots = ctx.files.find((f) => /(^|\/)(public\/)?robots\.txt$|(^|\/)app\/robots\.[jt]s$/.test(f.path));
    const listed = robots?.content.match(/disallow\s*:?\s*["']?\/?(admin|internal|private|staging|backup|secret|dashboard\/admin|api\/admin|\.env|config)\b/i);
    if (robots && listed) {
      out.push(issue("HST-14", "robots.txt points to private areas", `robots.txt lists ${listed[0].replace(/disallow\s*:?\s*["']?/i, "")}. Search engines skip it, but attackers read robots.txt first to find these.`, "Protect private areas with sign-in and remove them from robots.txt.", { path: robots.path, evidence: listed[0] }));
    }
    // HST-15: window messages accepted from any site.
    const msg = files.find((f) => /addEventListener\(\s*["']message["']/.test(f.content) && !/\.origin\b/.test(f.content));
    const star = first(files, /postMessage\([^)]*(token|session|user|auth|secret)[^)]*,\s*["']\*["']\)/i);
    if (msg || star) {
      out.push(issue("HST-15", msg ? "Messages accepted from any website" : "Sensitive data posted to any website", msg ? "The page listens for window messages without checking where they came from, so any site that frames or opens yours can send it commands." : "Sign-in data is posted to \"*\", so any site can receive it.", "Check event.origin against your own domains, and always name the target origin in postMessage.", msg ? { file: msg, index: msg.content.search(/addEventListener\(\s*["']message["']/) } : star));
    }
    // HST-16: signed-in responses marked as shareable cache.
    const cached = server.find((f) => /Cache-Control["']?\s*[:,]\s*["'][^"']*(public|s-maxage)/i.test(f.content) && /(cookies\(\)|getUser|getSession|auth\(\)|currentUser|session)/.test(f.content));
    if (cached) {
      const m = /Cache-Control["']?\s*[:,]\s*["'][^"']*(public|s-maxage)/i.exec(cached.content)!;
      out.push(issue("HST-16", "Signed-in pages can be cached and shown to others", "A response that depends on who's signed in is marked public, so a CDN can store one user's page and serve it to the next visitor.", "Use Cache-Control: private, no-store for anything that depends on the user.", { file: cached, index: m.index, match: m[0] }));
    }

    // MON-05: admin actions with no audit trail.
    const adminFiles = files.filter((f) => /(^|\/)(app|pages)\/(api\/)?admin\b|\/api\/admin\//.test(f.path));
    if (adminFiles.length && !/(audit|activity)_?log|admin_?actions|logAction|auditLog/i.test(files.map((f) => f.content).join("\n") + ctx.files.filter((f) => /\.sql$/.test(f.path)).map((f) => f.content).join("\n"))) {
      out.push(issue("MON-05", "No record of admin actions", "Admin pages can change or export data, but nothing records who did what, so you can't investigate a problem or a breach.", "Write an audit entry (who, what, when) for every admin action and data export.", { path: adminFiles[0].path }));
    }
    // MON-06: personal data in logs.
    const piiLog = first(server, /console\.(log|info|debug)\(\s*[^)]*\b(req\.body|body|user|email|password|phone|address|profile|customer)\b(?!\.id\b)/);
    if (piiLog) {
      out.push(issue("MON-06", "Personal data written to the logs", "User details are printed to the logs, where they're kept, copied to log tools and readable by anyone with access.", "Log IDs and events, not emails, passwords or request bodies.", piiLog));
    }
    // MON-08: migrations that can wipe data.
    const wipe = ctx.files.filter((f) => /\.sql$/.test(f.path) && !isTestPath(f.path) && !/seed/i.test(f.path)).map((f) => ({ f, m: /\b(drop\s+table|truncate|drop\s+column|delete\s+from\s+\S+\s*;)/i.exec(f.content) })).find((x) => x.m);
    if (wipe?.m) {
      out.push(issue("MON-08", "Database change that deletes data in one step", `${wipe.f.path} contains "${wipe.m[0].trim()}". Run against production, it removes data with no way back unless you have a tested backup.`, "Take a backup first, and prefer reversible steps (rename, then drop later). Never run destructive migrations without a restore plan.", { file: wipe.f, index: wipe.m.index, match: wipe.m[0] }));
    }
    void uiFiles;
    return out;
  },
};
