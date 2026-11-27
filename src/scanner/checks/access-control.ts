import type { Check, Finding } from "../types";
import { appKind, hasDep } from "./helpers";
import { clientFiles, first, hits, issue, serverFiles, uiFiles } from "./kit";
import { code } from "./helpers";

// Who can see and change what: object access by ID, admin checks done only in
// the browser, session tokens, prices sent from the browser, card handling and
// AI prompts that mix in secrets.

const ADMIN_KEY = /(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|serviceRoleKey|service_role|createAdminClient|firebase-admin|admin\.firestore\(\))/;
const BY_REQUEST_ID =
  /\.eq\(\s*["']id["']\s*,\s*(params|req\.(params|query|body)|request\.(params|query)|searchParams\.get|body|ctx\.params|event\.params)\b[^)]*\)|\.(findUnique|findFirst|findById|findByPk|doc)\(\s*\{?\s*(where\s*:\s*\{\s*)?(id\s*:\s*)?(params|req\.(params|query|body)|body)\.[a-z]*id\b/i;
const OWNER_FILTER = /\.eq\(\s*["'](user_id|owner_id|owner|created_by|author_id|profile_id|account_id|org_id|team_id)["']|userId\s*[:=]|user_id\s*:|where\s*:\s*\{[^}]*(userId|ownerId|authorId)|auth\.uid\(\)|getUser\(|currentUser|session\.user/;
const CLIENT_ROLE = /\b(isAdmin|is_admin|role\s*===?\s*["']admin["']|user\.role\s*===?|profile\.role\s*===?|\.role\s*!==?\s*["']admin["'])/;
const SERVER_ROLE = /\b(isAdmin|is_admin|role\s*===?\s*["']admin["']|\.role\b|has_role|requireAdmin|assertAdmin|app_metadata)/;
const TOKEN_IN_STORAGE = /localStorage\.setItem\(\s*["'`][^"'`]*(token|jwt|session|auth|access)[^"'`]*["'`]/i;
const JWT_NO_EXPIRY = /jwt\.sign\(\s*[^)]*\)/g;
const PRICE_FROM_CLIENT =
  /(unit_amount|amount|price)\s*:\s*(Number\()?\s*(req\.body|body|formData\.get|data|input|params|request\.json\(\)\)?)\??\.(\s*)?(amount|price|total|unit_amount)\b/i;
const CARD_INPUT = /(name|id|autoComplete)=["'](card-?number|cardnumber|cc-number|cvc|cvv|card_cvc|cc-csc)["']/i;
const CARD_STORE = /\b(card_number|cardNumber|cvv|cvc)\b\s*[:=,]/;
const SYSTEM_PROMPT = /(role\s*:\s*["']system["']\s*,\s*content\s*:|system\s*:\s*|systemPrompt\s*=|instructions\s*:)\s*[`"'][^`"']{0,400}\$\{[^}]*(process\.env|import\.meta\.env|API_KEY|SECRET|password|apiKey)/i;
const AI_TOOLS = /\b(tools|functions)\s*:\s*\[|\btool\(\s*\{|\bfunction_call\b|\btool_choice\b|\bexecute\s*:\s*async/;
const AI_WRITE_TOOL = /(delete|update|insert|upsert|send(Email|Mail)?|transfer|refund|exec|query)\s*\(/i;
const LOGGING = /@sentry\/|\bSentry\.init\b|\bpino\b|\bwinston\b|\blogtail\b|\b@axiomhq\b|\bdatadog\b|\bbetterstack\b|\bhighlight\.run\b|\bposthog-node\b|\baudit_log/i;

export const accessControlCheck: Check = {
  name: "access-control",
  ids: ["SEC-04", "SEC-05", "SEC-08", "SEC-19", "SEC-21", "SEC-22", "SEC-26", "SEC-30", "PAY-24", "SCT-10", "SCT-11"],
  run(ctx) {
    const out: Finding[] = [];
    const server = serverFiles(ctx);
    const client = clientFiles(ctx);

    // SEC-04: a record loaded by an ID from the request, with admin rights, and no owner check.
    for (const f of server) {
      if (!ADMIN_KEY.test(f.content)) continue;
      const m = BY_REQUEST_ID.exec(f.content);
      if (!m) continue;
      if (OWNER_FILTER.test(f.content)) continue;
      out.push(issue("SEC-04", "Records loaded by ID without checking who owns them", "This server code uses admin database access and loads a record using an ID from the request, with no check that it belongs to the signed-in user. Changing the ID in the request could show someone else's data.", "Check the signed-in user owns the record (for example add .eq(\"user_id\", user.id)), or use the user's own database client so access rules apply.", { file: f, index: m.index, match: m[0] }));
      break;
    }

    // SEC-05: role checks in the browser but none on the server.
    const clientRole = first(client, CLIENT_ROLE);
    if (clientRole && !server.some((f) => SERVER_ROLE.test(f.content)) && !ctx.files.some((f) => /\.sql$/.test(f.path) && /(role|is_admin)/i.test(f.content) && /policy/i.test(f.content))) {
      out.push(issue("SEC-05", "Admin checks happen only in the browser", "The app hides admin features in the browser, but we found no matching check on the server or in database rules. Anyone can call the server directly and skip the browser check.", "Repeat every permission check on the server or in database rules (row level security), not just in the interface.", clientRole));
    }

    // SEC-08: an admin area with no two-factor option anywhere.
    const adminFile = code(ctx).find((f) => /(^|\/)(app|pages|routes|screens|views)\/(.*\/)?\(?admin\)?\/[^/]*\.[jt]sx?$/i.test(f.path));
    const adminArea = adminFile ? { file: adminFile, index: 0 } : first(uiFiles(ctx), /(href=["']\/admin["'\/]|path\s*:\s*["']\/admin|AdminDashboard|role\s*===?\s*["']admin["'])/);
    const mfa = first(code(ctx), /\bmfa\.(enroll|challenge|verify)\b|\btotp\b|\bspeakeasy\b|\botplib\b|two[- ]factor|2fa\b|multiFactor|\bwebauthn\b|passkey/i);
    if (adminArea && !mfa) {
      out.push(issue("SEC-08", "Admin area without two-factor sign-in", "The app has an admin area, but no two-factor sign-in option in the code. A stolen password then gives full access.", "Turn on multi-factor sign-in for admin accounts (Supabase, Clerk and Auth.js all support it) and require it for admins.", adminArea));
    }

    // SEC-19: session tokens in localStorage, or JWTs that never expire.
    const stored = first(client, TOKEN_IN_STORAGE);
    if (stored) {
      out.push(issue("SEC-19", "Sign-in token stored where any script can read it", "Tokens saved in localStorage can be stolen by any script on the page, including a compromised third-party one.", "Keep session tokens in secure, HttpOnly cookies (your auth library can do this), and clear them at logout.", stored));
    } else {
      for (const f of server) {
        for (const m of f.content.matchAll(JWT_NO_EXPIRY)) {
          if (/expiresIn|exp\s*:/.test(m[0])) continue;
          out.push(issue("SEC-19", "Tokens created with no expiry", "A token with no expiry stays valid forever if it leaks.", "Set expiresIn (for example \"1h\") when signing tokens, and use refresh tokens for longer sessions.", { file: f, index: m.index ?? 0, match: m[0] }));
          break;
        }
        if (out.some((x) => x.checkId === "SEC-19")) break;
      }
    }

    // SEC-21 and SEC-22: AI prompts.
    const secretPrompt = first(code(ctx), SYSTEM_PROMPT);
    if (secretPrompt) {
      out.push(issue("SEC-22", "Secret values put into an AI prompt", "A key or secret is written into the AI's instructions. Users can often get a model to repeat its instructions word for word.", "Never put keys, passwords or other users' data in prompts. Keep them in server code the model can't see.", secretPrompt));
    }
    const toolFile = code(ctx).find((f) => AI_TOOLS.test(f.content) && AI_WRITE_TOOL.test(f.content) && /(openai|anthropic|@ai-sdk|generateText|streamText|chat\.completions|messages\.create)/.test(f.content));
    if (toolFile && !/(confirm|approval|human[- ]in[- ]the[- ]loop|requireConfirmation|allowlist|allowedTools)/i.test(toolFile.content)) {
      const m = AI_TOOLS.exec(toolFile.content)!;
      out.push(issue("SEC-21", "AI can change data with no confirmation step", "The AI has tools that write, delete or send things. A crafted message (or text inside a document or web page it reads) can steer it into misusing them.", "Limit tools to the signed-in user's own data, ask the user to confirm before any change, and never let text from documents or web pages trigger actions directly.", { file: toolFile, index: m.index, match: m[0] }));
    }

    // SEC-26: no error tracking or logging at all on an app with accounts.
    const hasAccounts = code(ctx).some((f) => /\bauth\.(signUp|signIn)|next-auth|@clerk\/|firebase\/auth/.test(f.content));
    if (hasAccounts && !code(ctx).some((f) => LOGGING.test(f.content)) && !hasDep(ctx, "@sentry/nextjs", "@sentry/react", "@sentry/node", "pino", "winston", "@logtail/node", "@axiomhq/js", "@vercel/otel")) {
      out.push(issue("SEC-26", "No logging or error tracking", "Without logs or alerts you can't tell if data was accessed or leaked, or report a breach within 72 hours.", "Add error tracking (for example Sentry) and keep logs of sign-ins and admin actions, without putting personal data in them.", { path: "package.json" }));
    }

    // SEC-30: phone apps storing tokens unprotected.
    if (appKind(ctx).mobile) {
      const asyncToken = first(code(ctx), /AsyncStorage\.setItem\(\s*["'`][^"'`]*(token|jwt|session|auth|password)/i);
      if (asyncToken && !hasDep(ctx, "expo-secure-store", "react-native-keychain", "react-native-encrypted-storage")) {
        out.push(issue("SEC-30", "Phone app stores sign-in tokens unprotected", "AsyncStorage isn't encrypted, so tokens can be read from a lost or compromised phone.", "Store tokens with expo-secure-store or react-native-keychain instead.", asyncToken));
      }
    }

    // PAY-24: payment amount taken from the browser.
    const price = first(server, PRICE_FROM_CLIENT);
    if (price) {
      out.push(issue("PAY-24", "Payment amount comes from the browser", "The server charges whatever amount the browser sends. Anyone can change it and pay what they like.", "Look up the price on the server from a product or price ID, never from the request.", price));
    }

    // SCT-10: card numbers through your own forms or storage.
    const cardField = first(uiFiles(ctx), CARD_INPUT);
    const cardStore = hits(server, CARD_STORE).find((h) => /(insert|create|save|upsert|update)/i.test(h.file.content));
    if (cardField || cardStore) {
      out.push(issue("SCT-10", "Card details handled by your own code", "Card numbers or security codes pass through your own forms or servers. That puts you in full scope of the card industry's PCI DSS rules, and storing security codes is never allowed.", "Use your payment provider's hosted checkout or card fields (Stripe Checkout or Elements) so card details never touch your code.", cardField ?? cardStore));
    }

    // SCT-11: embedded payment form with no content security policy.
    const embedded = first(uiFiles(ctx), /<(PaymentElement|CardElement|EmbeddedCheckout|Elements)\b|stripe\.elements\(/);
    const csp = ctx.files.some((f) => /content-security-policy/i.test(f.content));
    if (embedded && !csp) {
      out.push(issue("SCT-11", "Payment form on a page with no script protection", "Card rules (PCI DSS 4.0) require pages with an embedded payment form to control which scripts can run, so a malicious script can't skim card details.", "Add a Content-Security-Policy header for your checkout pages listing only the scripts you need, or use a hosted checkout page instead.", embedded));
    }
    return out;
  },
};
