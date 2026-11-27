import type { Check, Finding, RepoContext, SourceFile } from "../types";
import { code, hasDep, isTestPath } from "./helpers";
import { clientFiles, first, issue, serverFiles, uiFiles } from "./kit";
import { SECRET_PATTERNS } from "./secrets";
import { AUTH_SIGNALS, isHandler } from "./security-extra";

// Security: data exposure (DAT), keys (KEY) and sign-in (AUT) checks read from code.

const sqlFiles = (ctx: RepoContext) => ctx.files.filter((f) => /\.sql$/i.test(f.path) && !isTestPath(f.path));
const sqlText = (ctx: RepoContext) => sqlFiles(ctx).map((f) => f.content).join("\n");
const supabaseConfig = (ctx: RepoContext) => ctx.files.find((f) => /(^|\/)supabase\/config\.toml$/.test(f.path));
const ADMIN_KEY = /(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|serviceRoleKey|service_role|createAdminClient|createServiceClient|firebase-admin)/;

type Policy = { table: string; cmd: string; using: string; check: string; roles: string; file: SourceFile; index: number; text: string };

/** Reads `create policy` statements from SQL migrations. */
export function readPolicies(ctx: RepoContext): Policy[] {
  const out: Policy[] = [];
  const re = /create\s+policy\s+(?:"[^"]*"|\w+)\s+on\s+(?:public\.)?"?(\w+)"?([\s\S]*?);/gi;
  for (const file of sqlFiles(ctx)) {
    for (const m of file.content.matchAll(re)) {
      const body = m[2];
      const cmd = (body.match(/\bfor\s+(select|insert|update|delete|all)\b/i)?.[1] ?? "all").toLowerCase();
      const using = body.match(/\busing\s*\(([\s\S]*?)\)\s*(?:with\s+check|$)/i)?.[1] ?? body.match(/\busing\s*\(([\s\S]*)\)/i)?.[1] ?? "";
      const check = body.match(/\bwith\s+check\s*\(([\s\S]*)\)/i)?.[1] ?? "";
      const roles = body.match(/\bto\s+([\w, ]+?)(?:\s+using|\s+with|\s*$)/i)?.[1] ?? "public";
      out.push({ table: m[1].toLowerCase(), cmd, using: using.trim(), check: check.trim(), roles: roles.toLowerCase(), file, index: m.index ?? 0, text: m[0] });
    }
  }
  return out;
}

/** Column names per table from `create table` statements. */
export function readColumns(ctx: RepoContext): Map<string, string> {
  const cols = new Map<string, string>();
  for (const m of sqlText(ctx).matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?(\w+)"?\s*\(([\s\S]*?)\);/gi)) {
    cols.set(m[1].toLowerCase(), (cols.get(m[1].toLowerCase()) ?? "") + m[2].toLowerCase());
  }
  for (const m of sqlText(ctx).matchAll(/alter\s+table\s+(?:public\.)?"?(\w+)"?\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([^;]+);/gi)) {
    cols.set(m[1].toLowerCase(), (cols.get(m[1].toLowerCase()) ?? "") + "," + m[2].toLowerCase());
  }
  return cols;
}

const OPEN_EXPR = /^\s*\(?\s*true\s*\)?\s*$|^\s*\(?\s*auth\.(role|uid)\(\)\s*(=\s*'authenticated'|is\s+not\s+null)\s*\)?\s*$|^\s*\(?\s*\(select auth\.(role|uid)\(\)\)\s*(=\s*'authenticated'|is\s+not\s+null)\s*\)?\s*$/i;
const USER_DATA_TABLE = /user|profile|account|order|payment|message|chat|subscription|invoice|customer|note|document|file/i;
const OWNER_COLUMN = /\b(user_id|owner_id|owner|author_id|created_by|profile_id|account_id)\b/;
const BILLING_COLUMN = /\b(plan|credits|is_pro|is_premium|role|is_admin|subscription_status|tier|balance|stripe_customer_id)\b/;

export const secAccessCheck: Check = {
  name: "sec-access",
  ids: [
    "DAT-02", "DAT-03", "DAT-04", "DAT-05", "DAT-07", "DAT-11", "DAT-12", "DAT-14", "DAT-15", "DAT-17", "DAT-19", "DAT-20", "DAT-22", "DAT-23", "PMT-06",
    "KEY-05", "KEY-08", "KEY-09", "KEY-10", "KEY-14",
    "AUT-06", "AUT-07", "AUT-08", "AUT-09", "AUT-10", "AUT-11", "AUT-12", "AUT-13", "AUT-14", "AUT-16", "AUT-17", "AUT-19", "AUT-20",
    "SUP-05",
  ],
  coverage(ctx) {
    const ids = new Set(this.ids);
    const policies = readPolicies(ctx);
    if (!policies.length) for (const id of ["DAT-02", "DAT-03", "DAT-19", "PMT-06"]) ids.delete(id);
    if (!sqlFiles(ctx).length) for (const id of ["DAT-04", "DAT-05", "DAT-07", "DAT-15", "DAT-23"]) ids.delete(id);
    const cfg = supabaseConfig(ctx);
    if (!cfg) for (const id of ["AUT-06", "AUT-11", "AUT-14"]) ids.delete(id);
    if (!ctx.packageJson?.dependencies?.next) ids.delete("SUP-05");
    return [...ids];
  },
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const server = serverFiles(ctx);
    const client = clientFiles(ctx);
    const policies = readPolicies(ctx);
    const columns = readColumns(ctx);
    const sql = sqlText(ctx);
    const cfg = supabaseConfig(ctx)?.content ?? "";

    // DAT-02: policies that let anyone, or any signed-in user, see every row of user data.
    const wide = policies.find((p) => (p.cmd === "select" || p.cmd === "all") && OPEN_EXPR.test(p.using) && USER_DATA_TABLE.test(p.table) && OWNER_COLUMN.test(columns.get(p.table) ?? ""));
    if (wide) {
      out.push(issue("DAT-02", `Table "${wide.table}" lets everyone see every row`, `Row level security is on, but the policy's rule is "${wide.using || "true"}", so any visitor${/authenticated/.test(wide.roles + wide.using) ? " who signs up" : ""} can read every user's rows.`, `Limit it to the owner, for example: using ((select auth.uid()) = user_id).`, { file: wide.file, index: wide.index, match: wide.text.slice(0, 100) }));
    }
    // DAT-03: update policies with no "with check", or open write rules.
    const noCheck = policies.find((p) => (p.cmd === "update" || p.cmd === "all") && !p.check && OWNER_COLUMN.test(p.using));
    const openWrite = policies.find((p) => ["insert", "update", "delete", "all"].includes(p.cmd) && (OPEN_EXPR.test(p.using) || (p.cmd === "insert" && OPEN_EXPR.test(p.check))));
    if (openWrite) {
      out.push(issue("DAT-03", `Anyone can change data in "${openWrite.table}"`, `A ${openWrite.cmd} policy on "${openWrite.table}" has no real condition, so any visitor can add, change or delete rows.`, "Require the row's owner in both using (...) and with check (...), for example (select auth.uid()) = user_id.", { file: openWrite.file, index: openWrite.index, match: openWrite.text.slice(0, 100) }, "high"));
    } else if (noCheck) {
      out.push(issue("DAT-03", `Users can hand their rows to someone else in "${noCheck.table}"`, `The update policy on "${noCheck.table}" checks who owns the row before the change but not after it, so a user can change user_id and move rows into another account.`, "Add with check ((select auth.uid()) = user_id) to the update policy.", { file: noCheck.file, index: noCheck.index, match: noCheck.text.slice(0, 100) }));
    }
    // PMT-06: users can update their own plan, credits or role.
    const selfBilling = policies.find((p) => (p.cmd === "update" || p.cmd === "all") && /auth\.uid\(\)/.test(p.using + p.check) && BILLING_COLUMN.test(columns.get(p.table) ?? "") && !/revoke\s+update/i.test(sql));
    if (selfBilling) {
      const col = (columns.get(selfBilling.table) ?? "").match(BILLING_COLUMN)?.[1];
      out.push(issue("PMT-06", `Users can change their own ${col ?? "plan"}`, `The "${selfBilling.table}" table has a ${col} column, and its update policy lets users edit their own row. From the browser, a user can set themselves to a paid plan, more credits or admin.`, `Move ${col} to a table users can't write, or revoke update on that column (revoke update (${col}) on ${selfBilling.table} from authenticated) and only change it from your payment webhook.`, { file: selfBilling.file, index: selfBilling.index, match: selfBilling.text.slice(0, 100) }));
    }
    // DAT-19: a public profiles table that includes emails.
    const publicEmails = policies.find((p) => (p.cmd === "select" || p.cmd === "all") && OPEN_EXPR.test(p.using) && /\bemail\b/.test(columns.get(p.table) ?? ""));
    if (publicEmails) {
      out.push(issue("DAT-19", `Every user's email can be listed from "${publicEmails.table}"`, `"${publicEmails.table}" has an email column and a policy that lets anyone read every row, so the full user list can be downloaded with your public key.`, "Keep emails in a table only the owner can read, or create a view with just the public fields.", { file: publicEmails.file, index: publicEmails.index, match: publicEmails.text.slice(0, 100) }));
    }
    // DAT-04: security definer functions callable by anyone.
    for (const m of sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(\w+)"?[\s\S]*?security\s+definer[\s\S]*?(?:\$\$|\$function\$)[\s\S]*?(?:\$\$|\$function\$)/gi)) {
      const name = m[1];
      if (/^(handle_new_user|on_auth_|claim_next|set_updated_at|update_updated_at)/i.test(name)) continue;
      if (new RegExp(`revoke\\s+(all|execute)[\\s\\S]{0,60}\\b${name}\\b[\\s\\S]{0,80}from\\s+(public|anon)`, "i").test(sql)) continue;
      if (/auth\.uid\(\)|auth\.jwt\(\)|current_user|raise exception/i.test(m[0])) continue;
      const file = sqlFiles(ctx).find((f) => f.content.includes(m[0].slice(0, 60)));
      out.push(issue("DAT-04", `Database function "${name}" runs with admin rights for anyone`, `It's marked security definer, so it skips row level security, and nothing stops a visitor calling it with your public key.`, `Revoke it from the public (revoke execute on function ${name} from public, anon;), or check auth.uid() inside it.`, file ? { file, index: file.content.indexOf(m[0].slice(0, 60)), match: m[0].slice(0, 80) } : undefined));
      break;
    }
    // DAT-05: views that skip row level security.
    const view = sql.match(/create\s+(?:or\s+replace\s+)?view\s+(?:public\.)?"?(\w+)"?(?![^;]*security_invoker)[^;]*?\bas\b/i);
    if (view && /enable\s+row\s+level\s+security/i.test(sql)) {
      const file = sqlFiles(ctx).find((f) => f.content.includes(view[0]));
      out.push(issue("DAT-05", `View "${view[1]}" skips your security rules`, "In Postgres, views run with the rights of their owner by default, so a view over protected tables can show every row to anyone.", `Recreate it with security_invoker: create view ${view[1]} with (security_invoker = on) as ...`, file ? { file, index: file.content.indexOf(view[0]), match: view[0].slice(0, 80) } : undefined));
    }
    // DAT-07: realtime on tables whose rules are open.
    const realtime = [...sql.matchAll(/alter\s+publication\s+supabase_realtime\s+add\s+table\s+(?:public\.)?"?(\w+)"?/gi)].map((m) => m[1].toLowerCase());
    const leakyRealtime = realtime.find((t) => policies.some((p) => p.table === t && (p.cmd === "select" || p.cmd === "all") && OPEN_EXPR.test(p.using)) || !new RegExp(`alter\\s+table\\s+(public\\.)?"?${t}"?\\s+enable\\s+row\\s+level\\s+security`, "i").test(sql));
    if (leakyRealtime) {
      out.push(issue("DAT-07", `Live updates broadcast every row of "${leakyRealtime}"`, "This table is in Supabase realtime, but its read rules are open, so anyone subscribed sees every change from every user as it happens.", "Add an owner-only select policy to the table. Realtime follows the same rules.", { path: sqlFiles(ctx)[0]?.path ?? "supabase" }));
    }
    // DAT-11: request body saved straight to the database.
    const mass = first(server, /\.(insert|update|upsert)\(\s*(body|req\.body|data|input|payload|await\s+req(uest)?\.json\(\))\s*[,)]|\.(insert|update|upsert)\(\s*\{\s*\.\.\.(body|req\.body|data|input|payload)\b|prisma\.\w+\.(create|update)\(\s*\{\s*data\s*:\s*(body|req\.body|input)\s*[,}]/);
    if (mass) {
      out.push(issue("DAT-11", "Request saved to the database as-is", "Whatever the browser sends goes straight into the database. A user can add fields like role, plan or credits and give themselves access.", "Pick the fields you allow (for example with a zod schema) and save only those.", mass));
    }
    // DAT-12: whole rows of user tables returned to the browser.
    const selectAll = server.find((f) => isHandler(f) && /from\(\s*["'](users|profiles|accounts|customers)["']\s*\)\s*\.select\(\s*(["']\*["'])?\s*\)/.test(f.content) && /(json|Response|NextResponse|res\.send|return\s+\{)/.test(f.content));
    if (selectAll) {
      const m = /from\(\s*["'](users|profiles|accounts|customers)["']\s*\)\s*\.select\(\s*(["']\*["'])?\s*\)/.exec(selectAll.content)!;
      out.push(issue("DAT-12", "API returns whole user records", `This route selects every column of "${m[1]}" and returns it, which can include emails, tokens or internal flags the page never shows.`, "Select only the columns the page needs.", { file: selectAll, index: m.index, match: m[0] }));
    }
    // DAT-14: GraphQL introspection or API docs on in production.
    const intro = first(files, /introspection\s*:\s*true|graphiql\s*:\s*true|swaggerUi\.(serve|setup)|@fastify\/swagger-ui|\/api-docs/);
    if (intro) out.push(issue("DAT-14", "Your API's full structure is public", "GraphQL introspection or open API docs let anyone list every query, field and endpoint, which makes attacks much easier.", "Turn introspection and API docs off in production, or put them behind sign-in.", intro));
    // DAT-15: sequential IDs on public share pages.
    const serial = /\bid\s+(big)?serial\b|\bid\s+(big)?int(eger)?\s+generated\s+(always|by default)\s+as\s+identity/i.test(sql);
    const publicRoute = ctx.allPaths.find((p) => /(^|\/)app\/(?!.*(dashboard|admin|account|settings))[^]*\/(share|s|p|public|invoice|receipt|report)s?\/\[[a-z]*id\]\//i.test(p));
    if (serial && publicRoute) {
      out.push(issue("DAT-15", "Public links use counting numbers", `Pages like ${publicRoute.replace(/\/page\.[jt]sx?$/, "")} are opened by ID, and IDs count up (1, 2, 3), so anyone can open other people's pages by changing the number.`, "Use random IDs (uuid) or a long random share token for public links, and let links expire.", { path: publicRoute }));
    }
    // DAT-17: admin routes with no admin check.
    const adminRoute = files.find((f) => /(^|\/)(app|pages)\/(api\/)?admin\b|\/api\/admin\//.test(f.path) && !/(\.role\b|role\s*(===|!==|==)|is_?admin|isAdmin|app_metadata|requireAdmin|assertAdmin|ADMIN_EMAILS|admins?\.includes|has_role)/i.test(f.content.replace(/SERVICE_ROLE\w*|service_role/gi, "")));
    if (adminRoute) {
      out.push(issue("DAT-17", "Admin page or API with no admin check", `${adminRoute.path} is an admin route, but it never checks the user is an admin. Anyone who finds the address can use it.`, "Check the admin role on the server at the top of every admin page and route.", { file: adminRoute, index: 0 }));
    }
    // DAT-20: personal data or tokens in web addresses.
    const inUrl = first(files, /[?&](email|token|access_token|refresh_token|password|phone|api_key|apikey|session)=\$\{/i);
    if (inUrl) {
      out.push(issue("DAT-20", "Personal data or tokens put in web addresses", "Addresses end up in browser history, server logs and analytics tools, so emails and tokens in them leak.", "Send them in the request body or a header instead.", inUrl));
    }
    // DAT-22: admin database key used in a route with no sign-in check.
    const adminNoAuth = server.find((f) => isHandler(f) && ADMIN_KEY.test(f.content) && !AUTH_SIGNALS.test(f.content) && !/webhook|cron/i.test(f.path));
    if (adminNoAuth) {
      const m = ADMIN_KEY.exec(adminNoAuth.content)!;
      out.push(issue("DAT-22", "Admin database access in a route anyone can call", `${adminNoAuth.path} uses the database's admin key, which skips all security rules, and never checks who is calling.`, "Check the signed-in user first, or use the user's own database client so the rules apply.", { file: adminNoAuth, index: m.index, match: m[0] }));
    }
    // DAT-23: soft-deleted rows still returned.
    const softTables = [...columns.entries()].filter(([, c]) => /\bdeleted_at\b|\bis_deleted\b/.test(c)).map(([t]) => t);
    if (softTables.length && !files.some((f) => /deleted_at|is_deleted/.test(f.content)) && !/deleted_at\s+is\s+null|is_deleted\s*=\s*false/i.test(sql)) {
      out.push(issue("DAT-23", "Deleted items are still returned", `${softTables.join(", ")} mark rows as deleted instead of removing them, but no query or rule filters them out, so deleted items stay visible.`, "Filter deleted rows in your security rules (deleted_at is null) or delete them for real.", { path: sqlFiles(ctx)[0]?.path ?? "supabase" }));
    }

    // KEY-05: default or guessable secrets.
    const weak = first(files, /\b(jwt|session|cookie|auth|nextauth|app|signing|encryption)[_-]?secret\s*[:=]\s*["'`](secret|changeme|change-me|your[-_]?secret[\w-]*|supersecret|keyboard cat|mysecret|development|dev|test|123456|password|default)["'`]|jwt\.sign\([^,]+,\s*["'`][^"'`]{0,12}["'`]|\bsecret\s*:\s*process\.env\.\w+\s*(\|\||\?\?)\s*["'`][^"'`]+["'`]/i);
    if (weak) {
      out.push(issue("KEY-05", "Guessable or fallback secret", "A signing or session secret is a common default, too short, or falls back to a fixed value when the real one is missing. Anyone who guesses it can forge sign-ins.", "Use a long random secret from your host's environment settings, with no fallback value in code.", weak));
    }
    // KEY-08: keys in files people forget.
    const forgotten = ctx.files.find((f) => /(^|\/)(\.github\/workflows\/|Dockerfile|docker-compose|README|\.cursor\/|\.claude\/|\.vscode\/|\.mcp\.json|CLAUDE\.md|AGENTS\.md|\.windsurfrules|\.cursorrules)/i.test(f.path) && SECRET_PATTERNS.some((p) => new RegExp(p.regex.source).test(f.content)));
    if (forgotten) {
      out.push(issue("KEY-08", "Key in a config or docs file", `${forgotten.path} contains a key. Workflow files, Docker files, READMEs and AI tool settings are easy to forget and get shared.`, "Revoke the key, move it to a secret store (GitHub secrets, your host's environment settings), and remove it from the file.", { path: forgotten.path }));
    }
    // KEY-09: private key and certificate files.
    const keyFile = ctx.allPaths.find((p) => /\.(p12|pfx|jks|keystore|key)$|(^|\/)id_(rsa|ed25519|ecdsa)$/i.test(p) && !isTestPath(p) && !/\.pub$/.test(p)) ??
      ctx.files.find((f) => /\.pem$/i.test(f.path) && /PRIVATE KEY/.test(f.content))?.path;
    if (keyFile) {
      out.push(issue("KEY-09", "Private key file in the repository", `${keyFile} looks like a private key or certificate store. Anyone with the code can impersonate your app or service with it.`, "Delete it, add the pattern to .gitignore, and replace the key (it stays in Git history).", { path: keyFile }));
    }
    // KEY-10: secrets printed in logs or error messages.
    const logged = first(server, /console\.(log|info|warn|error|debug)\([^)]*(process\.env\.\w*(KEY|SECRET|TOKEN|PASSWORD)\w*|\b(apiKey|api_key|secretKey|accessToken|refreshToken|authorization)\b)/i);
    if (logged) {
      out.push(issue("KEY-10", "Secret written to the logs", "A key, token or password is printed to the logs, where hosting staff, log tools and anyone with dashboard access can read it.", "Remove the log line, or log only that the value exists, never the value.", logged));
    }
    // KEY-14: source maps switched on for production.
    const maps = ctx.files.find((f) => /(^|\/)(next|vite|nuxt)\.config\.[cm]?[jt]s$/.test(f.path) && /productionBrowserSourceMaps\s*:\s*true|sourcemap\s*:\s*true/.test(f.content));
    if (maps) {
      const m = /productionBrowserSourceMaps\s*:\s*true|sourcemap\s*:\s*true/.exec(maps.content)!;
      out.push(issue("KEY-14", "Source maps published with your site", "Source maps let anyone read your original code, comments and file layout from the browser.", "Turn them off for production, or upload them only to your error tracker.", { file: maps, index: m.index, match: m[0] }));
    }

    // AUT-06 / AUT-11 / AUT-14 / AUT-07: Supabase auth settings.
    if (cfg) {
      const confirm = /\[auth\.email\][\s\S]*?enable_confirmations\s*=\s*false/.exec(cfg);
      if (confirm) out.push(issue("AUT-06", "Accounts work before the email is confirmed", "Email confirmation is off, so anyone can sign up with someone else's address and use the account straight away.", "Set enable_confirmations = true under [auth.email] (and turn on Confirm email in the Supabase dashboard).", { path: "supabase/config.toml", evidence: confirm[0].split("\n").pop() }));
      const noJwt = /\[functions\.([\w-]+)\][^[]*verify_jwt\s*=\s*false/g;
      for (const m of cfg.matchAll(noJwt)) {
        if (/webhook|stripe|cron|public|callback|hook/i.test(m[1])) continue;
        out.push(issue("AUT-11", `Edge function "${m[1]}" doesn't check sign-in`, "verify_jwt is off, so anyone on the internet can call this function, not just signed-in users.", "Turn verify_jwt back on, or check the caller yourself at the top of the function.", { path: "supabase/config.toml", evidence: `[functions.${m[1]}] verify_jwt = false` }));
        break;
      }
      const otp = /otp_expiry\s*=\s*(\d+)/.exec(cfg);
      if (otp && Number(otp[1]) > 3600) out.push(issue("AUT-14", "Sign-in and reset links last too long", `Email links stay valid for ${Math.round(Number(otp[1]) / 3600)} hours. A link found in an old email or a forwarded message can still sign someone in.`, "Set otp_expiry to 3600 seconds (one hour) or less.", { path: "supabase/config.toml", evidence: otp[0] }));
      const minLen = /minimum_password_length\s*=\s*(\d+)/.exec(cfg);
      if (minLen && Number(minLen[1]) < 8) out.push(issue("AUT-07", "Passwords can be very short", `The minimum password length is ${minLen[1]}. Short passwords are guessed quickly.`, "Set minimum_password_length to at least 8, and turn on leaked password protection in Supabase.", { path: "supabase/config.toml", evidence: minLen[0] }));
    }
    if (!out.some((f) => f.checkId === "AUT-07")) {
      const short = first(files, /password[^\n]{0,60}\.min\(\s*[1-7]\s*[,)]|password\.length\s*(<|>=)\s*[1-7]\b|minLength=\{?["']?[1-7]["']?\}?[^>]*type=["']password/i);
      if (short) out.push(issue("AUT-07", "Passwords can be very short", "The sign-up form accepts passwords shorter than 8 characters.", "Require at least 8 characters, and check new passwords against known leaked ones (Supabase and Clerk can do this).", short));
    }
    // AUT-08: redirect after sign-in goes wherever the link says.
    const redirectFiles = files.filter((f) => /(searchParams\.get|query\.|params\.get)\(?\s*["']?(next|redirect|redirectTo|redirect_to|returnTo|return_to|callbackUrl|continue)["']?\)?/.test(f.content) && /(redirect\(|router\.(push|replace)\(|location(\.href)?\s*=|NextResponse\.redirect)/.test(f.content));
    const openRedirect = redirectFiles.find((f) => !/startsWith\(\s*["']\/["']\s*\)|startsWith\(\s*["']\/\/["']\s*\)|new URL\([^)]*\)\.origin|isSafe|safeRedirect|allowedRedirect|sameOrigin/i.test(f.content));
    if (openRedirect) {
      const m = /(next|redirect|redirectTo|redirect_to|returnTo|return_to|callbackUrl|continue)/.exec(openRedirect.content)!;
      out.push(issue("AUT-08", "Sign-in can send people to any website", `${openRedirect.path} redirects to whatever the "${m[1]}" parameter says. Phishing emails use links like this so the start of the address looks like yours.`, 'Only redirect to paths on your own site, for example: if (!next.startsWith("/") || next.startsWith("//")) next = "/".', { file: openRedirect, index: m.index, match: m[0] }));
    }
    // AUT-09: tokens decoded but never verified.
    const decodeOnly = server.find((f) => /\b(jwt\.decode|jwtDecode|decodeJwt)\(/.test(f.content) && !/\b(jwt\.verify|jwtVerify|verifyIdToken|getUser|getClaims)\b/.test(f.content));
    if (decodeOnly) {
      const m = /\b(jwt\.decode|jwtDecode|decodeJwt)\(/.exec(decodeOnly.content)!;
      out.push(issue("AUT-09", "Sign-in tokens read without being checked", "The server decodes the token to see who the user is but never verifies its signature, so anyone can write a token saying they're any user.", "Verify the token (jwt.verify, jose's jwtVerify, or supabase.auth.getUser) before trusting what's in it.", { file: decodeOnly, index: m.index, match: m[0] }));
    }
    // AUT-10 and SUP-05: sign-in only in middleware on a vulnerable Next.js.
    const nextVersion = String(ctx.packageJson?.dependencies?.next ?? "").replace(/^[^\d]*/, "");
    const vulnerableNext = isVulnerableNext(nextVersion);
    const mw = files.find((f) => /(^|\/)(src\/)?(middleware|proxy)\.[jt]s$/.test(f.path) && /(redirect|NextResponse\.redirect|getUser|getSession|auth\(|token)/.test(f.content));
    if (vulnerableNext) {
      out.push(issue("SUP-05", `Next.js ${nextVersion} has a critical flaw`, "This version lets attackers skip middleware with one request header (CVE-2025-29927). If middleware is where you check sign-in, protected pages are open.", "Update Next.js to the latest release for your major version.", { path: "package.json", evidence: `next@${nextVersion}` }));
    }
    if (mw) {
      const pagesCheck = server.some((f) => !f.path.includes(mw.path) && AUTH_SIGNALS.test(f.content));
      // API routes that never check who's calling, so they lean on middleware alone.
      const bare = server.find((f) => isHandler(f) && /\/api\//.test(f.path) && !AUTH_SIGNALS.test(f.content) && !/webhook|cron|health|callback|public|og|sitemap|robots/i.test(f.path));
      if (!pagesCheck || bare) {
        out.push(issue("AUT-10", "Sign-in is only checked in middleware", "Middleware is a first filter, not a lock. It has been bypassed before, and it doesn't run for every kind of request. Pages and API routes should check sign-in themselves.", "Check the user in each protected page, server action and API route too (for example with supabase.auth.getUser()).", bare ? { file: bare, index: 0 } : { file: mw, index: 0 }));
      }
    }
    // AUT-12: session cookies without protective settings.
    const cookieSet = first(server, /(cookies\(\)\)?\.set|cookieStore\.set|res\.cookie|setCookie|serialize)\(\s*["'`][^"'`]*(session|token|auth|sid|jwt)[^"'`]*["'`][^;]*?\)/i);
    if (cookieSet && !/httpOnly\s*:\s*true/i.test(cookieSet.match + cookieSet.file.content.slice(cookieSet.index, cookieSet.index + 400))) {
      out.push(issue("AUT-12", "Sign-in cookie can be read by scripts", "A session or token cookie is set without HttpOnly (and possibly without Secure and SameSite), so a malicious script on the page can steal it.", "Set httpOnly: true, secure: true and sameSite: \"lax\" on every sign-in cookie.", cookieSet));
    }
    // AUT-13: cookie sessions on a custom server with no CSRF protection.
    if (hasDep(ctx, "express-session", "cookie-session", "cookie-parser") && !hasDep(ctx, "csurf", "csrf-csrf", "lusca", "csrf", "tiny-csrf") && !files.some((f) => /sameSite\s*:\s*["'](strict|lax)["']|csrf/i.test(f.content))) {
      out.push(issue("AUT-13", "No protection against forged requests", "Your server uses cookie sessions but no CSRF protection, so another website can make a signed-in visitor's browser send requests to your app.", "Set sameSite: \"lax\" on the session cookie and add a CSRF library such as csrf-csrf.", { path: "package.json" }));
    }
    // AUT-16: permissions read from data users can edit.
    const metaRole = first([...files, ...sqlFiles(ctx)], /user_metadata\??\.(role|is_?admin|plan|tier|subscription)|raw_user_meta_data\s*->>?\s*'(role|is_admin|plan)'|auth\.jwt\(\)\s*->\s*'user_metadata'\s*->>?\s*'(role|is_admin|plan)'/i);
    if (metaRole) {
      out.push(issue("AUT-16", "Role or plan read from data users can edit", "user_metadata can be changed by the user from the browser, so anyone can give themselves admin or a paid plan.", "Keep roles and plans in app_metadata (only the server can change it) or a table users can't write.", metaRole));
    }
    // AUT-17: guessable invite or reset tokens.
    const weakToken = first(files, /(invite|reset|verification|verify|share|magic|token|code)\w*\s*[:=][^;\n]{0,60}Math\.random\(\)/i);
    if (weakToken) {
      out.push(issue("AUT-17", "Invite or reset codes are guessable", "Math.random() isn't secure, so invite, reset or share codes made with it can be predicted.", "Use crypto.randomUUID() or crypto.getRandomValues(), and make codes expire.", weakToken));
    }
    // AUT-19: seeded or hard-coded admin passwords.
    const seeded = first([...ctx.files.filter((f) => /seed|fixtures?\/|setup/i.test(f.path) && !isTestPath(f.path)), ...files], /(password|passwd|pass)\s*[:=]\s*["'`](admin|password|123456|12345678|admin123|password1|test1234|changeme|letmein|qwerty)["'`]|crypt\(\s*'(admin|password|123456|admin123)'/i);
    if (seeded) {
      out.push(issue("AUT-19", "Default password in the code", "A well-known password is written into the code or seed data. If that account exists in production, anyone can sign in as it.", "Remove the account or change its password, and never seed real environments with fixed passwords.", seeded));
    }
    // AUT-20: log in as a user with no record.
    const impersonate = first(server, /impersonat|log ?in ?as ?user|loginAsUser|signInAs\(|admin\.generateLink/i);
    if (impersonate && !/audit|log(s|ged)?\s*\(|insert\([^)]*(event|action|activity)/i.test(impersonate.file.content)) {
      out.push(issue("AUT-20", "Staff can log in as users with no record", "There's a way to sign in as another user, but nothing records who used it and when.", "Write an audit entry (who, which user, when, why) every time it's used, and limit it to named admins.", impersonate));
    }
    void uiFiles;
    void client;
    return out;
  },
};

/** Next.js versions affected by the middleware bypass (CVE-2025-29927). */
export function isVulnerableNext(v: string): boolean {
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return false;
  const [maj, min, pat] = m.slice(1).map(Number);
  const lt = (a: number[], b: number[]) => a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2])));
  const ver = [maj, min, pat];
  if (maj === 15) return lt(ver, [15, 2, 3]);
  if (maj === 14) return lt(ver, [14, 2, 25]);
  if (maj === 13) return lt(ver, [13, 5, 9]);
  if (maj === 12) return lt(ver, [12, 3, 5]);
  if (maj === 11) return !lt(ver, [11, 1, 4]);
  return false;
}
