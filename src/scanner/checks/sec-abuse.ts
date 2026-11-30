import type { Check, Finding, RepoContext } from "../types";
import { code, hasDep } from "./helpers";
import { clientFiles, first, issue, serverFiles, uiFiles } from "./kit";
import { AUTH_SIGNALS, isHandler, RATE_LIMIT_SIGNALS } from "./security-extra";
import { detectProfile } from "@/coverage/profile";

// Security: cost abuse (CST), AI features (AIS), payments logic (PMT) and
// bots and abuse (ABU), read from code.

const AI_CALL = /(chat\.completions\.create|responses\.create|messages\.create|generateText|streamText|generateObject|streamObject|images\.generate|embeddings\.create|replicate\.run|fal\.(run|subscribe)|GoogleGenerativeAI|generateContent)\s*\(/;
const MAX_TOKENS = /max_tokens|maxTokens|max_output_tokens|max_completion_tokens|maxOutputTokens|max_new_tokens/;
const SENDS_EMAIL = /resend\.emails\.send|sendMail\(|sgMail\.send|postmark|mailgun|sendEmail\(|emails\.send|\.send\(\s*\{[^}]*\bto\s*:/;
const CAPTCHA = /turnstile|hcaptcha|recaptcha|botid|arcjet|captcha/i;
const ADMIN_KEY = /(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SECRET_KEY|serviceRoleKey|service_role|createAdminClient|createServiceClient)/;
const MODERATION = /moderations\.create|omni-moderation|safety_?settings|HarmCategory|content_?filter|moderat(e|ion)\(/i;
const USER_URL = /(body|req\.body|data|input|args|params|query|json)\??\.(url|link|href|target|endpoint|webhook(_?url)?|image(_?url)?|src)\b|searchParams\.get\(\s*["'](url|link|href|target|src|image)["']\)/;
const ALLOWLIST = /allow(ed)?(list|Hosts|Domains|Origins)|isAllowed|safeUrl|hostIsPublic|isPrivate|ssrf|new URL\([^)]*\)\.(hostname|host)\s*(===|!==|in)|ALLOWED_/i;

const handlers = (ctx: RepoContext) => serverFiles(ctx).filter(isHandler);
const unlimited = (text: string) => !RATE_LIMIT_SIGNALS.test(text) && !CAPTCHA.test(text);

export const secAbuseCheck: Check = {
  name: "sec-abuse",
  ids: [
    "CST-01", "CST-03", "CST-04", "CST-05", "CST-06", "CST-07", "CST-08", "CST-09", "CST-10", "CST-12", "CST-13", "CST-15", "CST-18", "CST-19", "CST-20", "CST-22", "CST-23",
    "AIS-03", "AIS-04", "AIS-05", "AIS-06", "AIS-07", "AIS-08", "AIS-09",
    "PMT-03", "PMT-04", "PMT-05", "PMT-08", "PMT-09", "PMT-11",
    "ABU-01", "ABU-02", "ABU-03", "ABU-04", "ABU-05", "ABU-06", "ABU-09", "ABU-11",
  ],
  coverage(ctx) {
    const p = detectProfile(ctx);
    const ids = new Set(this.ids);
    // Checks that need a feature only count as run when the feature exists.
    if (!p.ai) for (const id of [...ids]) if (/^(AIS|CST-0[1-6])/.test(id)) ids.delete(id);
    if (!p.payments) for (const id of [...ids]) if (id.startsWith("PMT")) ids.delete(id);
    if (!p.sms) ids.delete("CST-09");
    if (!p.email) for (const id of ["CST-08", "ABU-03", "ABU-06"]) ids.delete(id);
    if (!ctx.files.some((f) => /(^|\/)supabase\/config\.toml$/.test(f.path))) for (const id of ["CST-20", "CST-23"]) ids.delete(id);
    return [...ids];
  },
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const server = serverFiles(ctx);
    const routes = handlers(ctx);
    const client = clientFiles(ctx);
    const all = files.map((f) => f.content).join("\n");
    const cfg = ctx.files.find((f) => /(^|\/)supabase\/config\.toml$/.test(f.path))?.content ?? "";
    const profile = detectProfile(ctx);

    // --- AI cost ---
    const aiRoutes = routes.filter((f) => AI_CALL.test(f.content));
    const openAi = aiRoutes.find((f) => !AUTH_SIGNALS.test(f.content));
    if (openAi) {
      const m = AI_CALL.exec(openAi.content)!;
      out.push(issue("CST-01", "AI endpoint anyone can call", `${openAi.path} calls an AI model without checking who's asking. Bots can use it as a free AI service on your bill.`, "Require sign-in before calling the model, and add a per-user daily limit.", { file: openAi, index: m.index, match: m[0] }));
    }
    const noCap = files.find((f) => AI_CALL.test(f.content) && !/embeddings\.create|images\.generate/.test(f.content) && !MAX_TOKENS.test(f.content));
    if (noCap) {
      const m = AI_CALL.exec(noCap.content)!;
      out.push(issue("CST-03", "No limit on AI reply length", "The AI call sets no maximum output, and the prompt length isn't capped, so one request can cost far more than normal.", "Set max_tokens (or maxOutputTokens) and cut long user input before sending it.", { file: noCap, index: m.index, match: m[0] }));
    }
    const pickModel = first(server, /model\s*:\s*(body|req\.body|data|input|json|params)\??\.model\b|const\s*\{[^}]*\bmodel\b[^}]*\}\s*=\s*(await\s+)?(req|request)\.json\(\)|model\s*:\s*searchParams\.get\(/);
    if (pickModel) {
      out.push(issue("CST-04", "The browser chooses the AI model", "The model name comes from the request, so a visitor can switch to the most expensive model you have access to.", "Pick the model on the server, or check it against a short list of allowed models.", pickModel));
    }
    const loop = files.find((f) => AI_CALL.test(f.content) && /while\s*\(\s*(true|!done|.*tool_calls|.*stop_reason|.*finish_reason)/.test(f.content) && !/maxSteps|max_steps|maxIterations|max_iterations|stepCountIs|stopWhen|MAX_(STEPS|TURNS|ITERATIONS)|iterations?\s*[<>]=?\s*\d|steps?\s*[<>]=?\s*\d/.test(f.content));
    if (loop) {
      const m = /while\s*\(/.exec(loop.content)!;
      out.push(issue("CST-05", "AI agent loop with no step limit", "The AI keeps calling tools until it decides to stop. A crafted prompt can keep it going, and every step costs money.", "Cap the number of steps (for example 10) and stop when the cap is hit.", { file: loop, index: m.index, match: m[0] }));
    }
    const browserAi = first(client, /dangerouslyAllowBrowser\s*:\s*true|(NEXT_PUBLIC|VITE|EXPO_PUBLIC|REACT_APP)_(OPENAI|ANTHROPIC|GEMINI|GROQ|MISTRAL|REPLICATE|OPENROUTER|ELEVENLABS)\w*/);
    if (browserAi) {
      out.push(issue("CST-06", "AI key sent to the browser", "The AI provider key is available in the browser, so anyone can copy it and run up your bill directly with the provider.", "Call the AI from server code only, keep the key in server-side environment variables, and revoke the exposed key.", browserAi));
    }

    // --- Sign-ups, email and texts ---
    const freeCredits = /credits?\s+(integer|int|numeric|bigint)\s+(not null\s+)?default\s+[1-9]|free_?(credits|trial|generations)|trial_period_days/i.test(all + ctx.files.filter((f) => /\.sql$/.test(f.path)).map((f) => f.content).join("\n"));
    const confirmOff = /enable_confirmations\s*=\s*false/.test(cfg);
    if (freeCredits && profile.accounts && !CAPTCHA.test(all) && (confirmOff || !/email_confirmed_at|emailVerified|email_verified|confirmed_at/.test(all))) {
      out.push(issue("CST-07", "Free credits can be farmed with new accounts", "New accounts get free credits or a trial, and there's no bot check or confirmed email, so one person can make hundreds of accounts.", "Require a confirmed email and a bot check (Cloudflare Turnstile) before free credits, and block disposable email domains.", { path: "package.json" }));
    }
    const mailRoute = routes.find((f) => SENDS_EMAIL.test(f.content) && unlimited(f.content) && !/webhook|cron/i.test(f.path));
    if (mailRoute && !hasDep(ctx, /rate-?limit/i, "@upstash/ratelimit")) {
      const m = SENDS_EMAIL.exec(mailRoute.content)!;
      out.push(issue("CST-08", "Email-sending endpoint with no limit", `${mailRoute.path} sends email with no rate limit or bot check. Bots can send thousands, costing money and getting your domain marked as spam.`, "Add a per-IP and per-user rate limit and a bot check to the form.", { file: mailRoute, index: m.index, match: m[0] }));
      if (/invite/i.test(mailRoute.path + mailRoute.content.slice(0, 2000))) {
        out.push(issue("ABU-06", "Invites can be sent to strangers in bulk", "The invite feature sends email to any address with no limit, so it can be used to spam people from your domain.", "Limit invites per user per day and require a confirmed account.", { file: mailRoute, index: m.index, match: m[0] }));
      }
    }
    const sms = first(files, /signInWithOtp\(\s*\{\s*phone|verify\.v2\.services\([^)]*\)\.verifications\.create|messages\.create\(\s*\{[^}]*\bto\s*:/);
    if (sms && unlimited(sms.file.content) && !hasDep(ctx, /rate-?limit/i, "@upstash/ratelimit")) {
      out.push(issue("CST-09", "Text message codes can be triggered without limits", "Bots use unprotected SMS code forms to send thousands of texts to premium numbers they own (SMS pumping), and you pay for every one.", "Add a bot check and per-number and per-IP limits, block countries you don't serve, and turn on your SMS provider's fraud protection.", sms));
    }
    const upload = first(files, /\.storage\s*\.from\([^)]*\)\s*\.upload\(|multer\(|formData\.get\(\s*["']file["']\)\s*as\s+(File|Blob)\b|instanceof\s+File\b|createSignedUploadUrl|UploadThing|uploadthing/);
    if (upload && !/size\s*[<>]|maxFileSize|fileSizeLimit|file_size_limit|limits\s*:\s*\{|maxSize|max_size|MAX_(FILE|UPLOAD)/i.test(all + cfg)) {
      out.push(issue("CST-10", "File uploads with no size limit", "Uploads have no size, type or count limit, so someone can fill your storage and run up storage and bandwidth bills.", "Set a file size limit and allowed types on the storage bucket and check them in code.", upload));
    }
    const imgCfg = ctx.files.find((f) => /(^|\/)next\.config\.[cm]?[jt]s$/.test(f.path) && /hostname\s*:\s*["']\*\*?["']|domains\s*:\s*\[[^\]]*["']\*["']/.test(f.content));
    if (imgCfg) {
      const m = /hostname\s*:\s*["']\*\*?["']|domains\s*:\s*\[[^\]]*["']\*["']/.exec(imgCfg.content)!;
      out.push(issue("CST-12", "Image resizing open to any website", "next/image will resize images from any address, so others can use your site as a free image service on your hosting bill.", "List only the hosts you load images from in images.remotePatterns.", { file: imgCfg, index: m.index, match: m[0] }));
    }
    const userLimit = first(server, /\.(limit|range|take)\(\s*(Number\(|parseInt\()?\s*(searchParams\.get|query\.|body\.|req\.query|params\.)[^)]*\)/);
    if (userLimit && !/Math\.min/.test(userLimit.file.content)) {
      out.push(issue("CST-13", "Visitors choose how much data to fetch", "The number of rows comes from the request with no maximum, so one request can pull your whole table.", "Cap it on the server, for example Math.min(limit, 100).", userLimit));
    }
    const webhook = routes.find((f) => /webhook/i.test(f.path) && (AI_CALL.test(f.content) || SENDS_EMAIL.test(f.content)) && !/after\(|waitUntil|queue|inngest|trigger\.dev|qstash/i.test(f.content));
    if (webhook) {
      out.push(issue("CST-15", "Webhook does slow work before replying", "This webhook sends email or calls AI before answering. If it's slow, the sender retries, the work runs again and again, and so does the bill.", "Reply straight away, then do the slow work in the background (after(), waitUntil or a queue), and skip events you've already handled.", { file: webhook, index: 0 }));
    }
    const cronRoute = routes.find((f) => /cron|jobs?\/|tasks?\/|queue/i.test(f.path) && !/CRON_SECRET|authorization|x-vercel-cron|Bearer|signature|verify/i.test(f.content));
    if (cronRoute) {
      out.push(issue("CST-18", "Scheduled job anyone can trigger", `${cronRoute.path} looks like a scheduled job but doesn't check a secret, so anyone can run it as often as they like.`, "Check a CRON_SECRET header (Vercel sends one) and reject everything else.", { file: cronRoute, index: 0 }));
    }
    const paidProxy = routes.find((f) => /maps\.googleapis\.com|places\.googleapis|serpapi|firecrawl|scrapingbee|apify|browserless|brightdata|clearbit|hunter\.io|apollo\.io|people data labs/i.test(f.content) && !AUTH_SIGNALS.test(f.content));
    if (paidProxy) {
      out.push(issue("CST-19", "Paid service passed through with no sign-in", `${paidProxy.path} calls a paid service for whoever asks, so others can use it at your expense.`, "Require sign-in and add a per-user limit.", { file: paidProxy, index: 0 }));
    }
    const maxRows = /max_rows\s*=\s*(\d+)/.exec(cfg);
    if (maxRows && Number(maxRows[1]) > 10_000) {
      out.push(issue("CST-20", "Database API returns huge pages", `The API can return ${Number(maxRows[1]).toLocaleString("en-GB")} rows in one request, which makes scraping and runaway costs easy.`, "Set max_rows to 1000 or less in supabase/config.toml.", { path: "supabase/config.toml", evidence: maxRows[0] }));
    }
    const clientCredits = first(client, /\.update\(\s*\{[^}]*\b(credits|balance|usage|quota|tokens_used|generations)\s*:/);
    const raceCredits = server.find((f) => /select\([^)]*(credits|balance)/.test(f.content) && /update\(\s*\{[^}]*(credits|balance)\s*:\s*\w+(\.\w+)?\s*-\s*/.test(f.content) && !/rpc\(|decrement|for update|atomic|transaction/i.test(f.content));
    if (clientCredits || raceCredits) {
      out.push(issue("CST-22", clientCredits ? "Credits are changed from the browser" : "Credits can be spent twice", clientCredits ? "The browser updates the user's credits itself, so anyone can set any number." : "Credits are read, then written back minus one. Sending two requests at the same moment spends one credit for two uses.", "Change credits only on the server, in one atomic step (a database function that checks and subtracts together).", clientCredits ?? { file: raceCredits!, index: raceCredits!.content.search(/update\(/) }));
    }
    if (/enable_anonymous_sign_ins\s*=\s*true/.test(cfg) && !/\[auth\.captcha\][\s\S]*?enabled\s*=\s*true/.test(cfg)) {
      out.push(issue("CST-23", "Anonymous sign-ins with no bot check", "Anyone can create unlimited anonymous accounts, which fills your database and inflates per-user costs.", "Turn on CAPTCHA for auth in Supabase, or turn anonymous sign-ins off.", { path: "supabase/config.toml", evidence: "enable_anonymous_sign_ins = true" }));
    }

    // --- AI features ---
    if (profile.ai) {
      const raw = files.find((f) => /dangerouslySetInnerHTML\s*=\s*\{\s*\{\s*__html\s*:\s*[^}]*(message|completion|response|answer|content|output|text|markdown)/i.test(f.content) || (/rehype-raw/.test(f.content) && AI_CALL.test(all)));
      if (raw) {
        const m = /dangerouslySetInnerHTML|rehype-raw/.exec(raw.content)!;
        out.push(issue("AIS-03", "AI replies shown as raw HTML", "AI output goes into the page as HTML, so a crafted prompt or document can make it run scripts or load images that send data elsewhere.", "Render AI output as text or sanitised markdown (no raw HTML), and block images from unknown sites.", { file: raw, index: m.index, match: m[0] }));
      }
      const exec = files.find((f) => AI_CALL.test(f.content) && /\beval\(|new Function\(|\$queryRawUnsafe|\$executeRawUnsafe|sql\.unsafe\(|rpc\(\s*["'](exec_sql|execute_sql|run_sql|query)["']|vm\.run|child_process/.test(f.content));
      if (exec) {
        const m = /\beval\(|new Function\(|\$queryRawUnsafe|\$executeRawUnsafe|sql\.unsafe\(|rpc\(\s*["'](exec_sql|execute_sql|run_sql|query)["']|vm\.run|child_process/.exec(exec.content)!;
        out.push(issue("AIS-04", "AI-written code or queries are run directly", "Code or SQL produced by the AI is executed, so anyone who can influence the prompt can run their own commands on your server or database.", "Never run AI output directly. Let the AI choose from fixed, parameterised actions instead.", { file: exec, index: m.index, match: m[0] }));
      }
      const vector = files.find((f) => /match_documents|similarity_search|\.rpc\(\s*["']match_\w+["']|vectorStore\.(similaritySearch|asRetriever)|index\.query\(\s*\{/.test(f.content) && !/user_id|userId|owner|tenant|org_id|filter\s*:/.test(f.content));
      if (vector) {
        const m = /match_documents|similarity_search|\.rpc\(\s*["']match_\w+["']|vectorStore\.(similaritySearch|asRetriever)|index\.query\(/.exec(vector.content)!;
        out.push(issue("AIS-05", "AI document search isn't limited to the user's files", "The search that feeds the AI isn't filtered by user, so the AI can quote someone else's documents.", "Filter the search by the signed-in user's ID (or organisation), in the database function itself.", { file: vector, index: m.index, match: m[0] }));
      }
      const toolFetch = files.find((f) => /(tools|functions)\s*:|tool\(\s*\{/.test(f.content) && /fetch\(\s*(args|input|params|parameters)\??\.(url|link)/.test(f.content) && !ALLOWLIST.test(f.content));
      if (toolFetch) {
        const m = /fetch\(\s*(args|input|params|parameters)\??\.(url|link)/.exec(toolFetch.content)!;
        out.push(issue("AIS-06", "The AI can fetch any address", "An AI tool fetches whatever web address it's given, including internal ones like cloud metadata, which a crafted prompt can exploit.", "Only allow public addresses on a list of approved sites, and block private and internal ones.", { file: toolFetch, index: m.index, match: m[0] }));
      }
      if (profile.chatbot && !MODERATION.test(all)) {
        const chat = first(files, AI_CALL);
        out.push(issue("AIS-07", "No filter on what goes in or out of the AI", "Without moderation, people can use your chatbot for anything, which costs you and can get your key banned under the provider's usage policy.", "Run inputs through the provider's free moderation endpoint and keep the system prompt focused on your use case.", chat));
      }
      const chatPolicy = ctx.files.find((f) => /\.sql$/.test(f.path) && /create\s+policy[^;]*on\s+(public\.)?"?(chats?|conversations?|messages?|threads?)"?[^;]*using\s*\(\s*true\s*\)/i.test(f.content));
      const chatPublic = first([...files, ...ctx.files.filter((f) => /\.sql$/.test(f.path))], /(chats?|conversations?|threads?)[^;\n]{0,80}(is_public|visibility)\s+\w+\s+default\s+(true|'public')/i);
      if (chatPolicy || chatPublic) {
        out.push(issue("AIS-08", "Saved chats can be read by others", "Chat history is readable by anyone, or shared publicly by default. Chats often hold personal details.", "Make chats owner-only, and keep sharing off until the user turns it on.", chatPublic ?? { path: chatPolicy!.path }));
      }
      const toolAdmin = files.find((f) => /(tools|functions)\s*:|tool\(\s*\{/.test(f.content) && AI_CALL.test(f.content) && ADMIN_KEY.test(f.content));
      if (toolAdmin) {
        const m = ADMIN_KEY.exec(toolAdmin.content)!;
        out.push(issue("AIS-09", "AI tools run with admin database access", "The AI's tools use the admin database key, so a crafted prompt can reach every user's data.", "Give tools the signed-in user's own database client, so normal security rules apply.", { file: toolAdmin, index: m.index, match: m[0] }));
      }
    }

    // --- Payments logic ---
    if (profile.payments) {
      const gate = first(client, /\b(isPro|isPremium|is_pro|is_premium|hasPaid|isSubscribed|subscription_?status|plan)\s*(===|==|!==)\s*["']?(pro|premium|paid|active|true)["']?|localStorage\.(get|set)Item\(\s*["'][^"']*(pro|premium|paid|plan|subscri)/i);
      if (gate && !server.some((f) => /(is_?pro|is_?premium|subscription|plan|entitlement|has_?paid)/i.test(f.content))) {
        out.push(issue("PMT-03", "Paid features are unlocked in the browser", "The app decides who has paid in the browser and the server never checks, so anyone can flip the flag and use paid features free.", "Check the user's plan on the server (or in database rules) before doing any paid work.", gate));
      }
      const success = files.find((f) => /(success|thank|confirm|complete)/i.test(f.path) && !/webhook/i.test(f.path) && /\.(update|insert|upsert)\(\s*\{[^}]*(plan|is_?pro|is_?premium|subscription|credits|paid|tier)\s*:/i.test(f.content) && !/sessions\.retrieve|payment_status|retrieve\(/.test(f.content));
      if (success) {
        const m = /\.(update|insert|upsert)\(/.exec(success.content)!;
        out.push(issue("PMT-04", "Access is granted on the thank-you page", "The plan is upgraded when the visitor lands on the success page, without checking with Stripe that they paid. Anyone can open that page directly.", "Grant access only from the payment webhook, or check the checkout session with Stripe (payment_status = paid) first.", { file: success, index: m.index, match: m[0] }));
      }
      const hook = files.find((f) => /constructEvent|webhooks\.(constructEvent|verify)|stripe-signature/i.test(f.content));
      // Upserts keyed on Stripe's own IDs are safe to repeat; adding to a balance isn't.
      const repeatSafe = /\.upsert\(/.test(all) && !/(credits?|balance|tokens?|points)\s*(\+=|:\s*[^,}\n]*\+)|increment/i.test(all);
      if (hook && !repeatSafe && !/event\.id|event_id|processed_events|idempotenc|already (handled|processed)|onConflict|on conflict|ignoreDuplicates/i.test(all)) {
        out.push(issue("PMT-05", "Payment events can be processed twice", "Stripe can send the same event more than once, and this webhook doesn't remember which ones it handled, so credits or access can be granted twice.", "Store each event.id and skip ones you've seen, or make the updates idempotent (upsert on a unique key).", { file: hook, index: 0 }));
      }
      if (hook && /checkout\.session\.completed|invoice\.paid/.test(hook.content) && !/customer\.subscription\.(deleted|updated)|invoice\.payment_failed|charge\.refunded/.test(hook.content) && profile.subscriptions) {
        out.push(issue("PMT-09", "Access continues after cancelling or a failed payment", "The webhook grants access when people pay, but never removes it when a subscription ends, a renewal fails or a payment is refunded.", "Handle customer.subscription.deleted, customer.subscription.updated and invoice.payment_failed, and remove access when needed.", { file: hook, index: 0 }));
      }
      const qty = first(server, /quantity\s*:\s*(Number\()?\s*(body|req\.body|data|input|json)\??\.(quantity|qty|seats)|currency\s*:\s*(body|req\.body|data|input)\??\.currency/);
      if (qty && !/Math\.(max|min)|\.positive\(\)|\.int\(\)|quantity\s*[<>]=?\s*\d/.test(qty.file.content)) {
        out.push(issue("PMT-08", "Quantity or currency comes from the browser unchecked", "The order quantity or currency is taken from the request without checks, so zero, negative or very large values, or a cheaper currency, can get through.", "Check quantity is a whole number in an allowed range and fix the currency on the server.", qty));
      }
      const checkoutRoute = routes.find((f) => /checkout\.sessions\.create|paymentIntents\.create|setupIntents\.create/.test(f.content) && !AUTH_SIGNALS.test(f.content) && unlimited(f.content));
      if (checkoutRoute) {
        out.push(issue("PMT-11", "Checkout can be started endlessly by bots", "Anyone can create payment sessions without signing in or a limit. Fraudsters use this to test stolen cards, which gets Stripe accounts flagged.", "Require sign-in or a bot check before creating checkout sessions, and add a rate limit. Turn on Stripe Radar rules.", { file: checkoutRoute, index: 0 }));
      }
    }

    // --- Bots and abuse ---
    const signup = files.find((f) => /auth\.signUp\(|createUserWithEmailAndPassword|signUp\.create|\/api\/(auth\/)?(signup|register)/.test(f.content));
    if (signup && !CAPTCHA.test(all) && !hasDep(ctx, /turnstile|hcaptcha|recaptcha|botid|arcjet/)) {
      out.push(issue("ABU-01", "No bot check on sign-up", "Bots can create accounts as fast as they like, filling your database with fake users and abusing free features.", "Add Cloudflare Turnstile (free) to sign-up, or turn on Supabase's built-in CAPTCHA for auth.", { file: signup, index: 0 }));
    }
    const publicList = routes.find((f) => /export\s+(async\s+)?function\s+GET|app\.get\(/.test(f.content) && /\.select\(\s*["']\*["']\s*\)/.test(f.content) && !/\.(limit|range)\(/.test(f.content) && !AUTH_SIGNALS.test(f.content));
    if (publicList) {
      out.push(issue("ABU-02", "Public API returns every record at once", `${publicList.path} returns a whole table to anyone with no page size, which makes scraping trivial.`, "Add a page size (for example 50) and require sign-in if the data isn't meant to be public.", { file: publicList, index: 0 }));
    }
    const formMail = routes.find((f) => SENDS_EMAIL.test(f.content) && /html\s*:\s*`[^`]*\$\{\s*(body|data|input|message|name|values)\b/.test(f.content) && !/escape|sanitize|DOMPurify|encode/i.test(f.content));
    if (formMail) {
      const m = /html\s*:\s*`/.exec(formMail.content)!;
      out.push(issue("ABU-03", "Form text goes straight into your emails", "What someone types into the form is put into an email as HTML, so strangers can send their own links and content from your address.", "Escape user text before putting it in an email, or send it as plain text, and only email your own team.", { file: formMail, index: m.index, match: m[0] }));
    }
    const redirect = files.find((f) => /(searchParams\.get|query\.)\(?\s*["']?(url|to|target|dest|destination|link|goto|r|u)["']?\)?/.test(f.content) && /(redirect\(|NextResponse\.redirect\(|res\.redirect\(|location(\.href)?\s*=)/.test(f.content) && !/startsWith\(\s*["']\/["']|allow(ed)?(list|Hosts|Domains)|isSafe|ALLOWED_/i.test(f.content));
    if (redirect) {
      out.push(issue("ABU-04", "A link on your domain redirects anywhere", `${redirect.path} sends visitors to whatever address is in the link. Phishers use these to make a malicious link look like it's yours.`, "Only redirect to your own pages or a fixed list of sites.", { file: redirect, index: 0 }));
    }
    const svg = first(files, /accept\s*[:=]\s*["'{][^"'}]*(image\/svg\+xml|\.svg|text\/html|\.html?)\b|allowed_mime_types\s*=\s*\[[^\]]*(svg|html)/i);
    if (svg) {
      out.push(issue("ABU-05", "Uploads can include SVG or HTML", "Uploaded SVG and HTML files can contain scripts. If they're served from your domain, they can steal sign-ins from anyone who opens them.", "Block SVG and HTML uploads, or serve user files from a separate domain with Content-Disposition: attachment.", svg));
    }
    const ssrf = server.find((f) => USER_URL.test(f.content) && /\bfetch\(|axios\.(get|post)\(|got\(|request\(/.test(f.content) && !ALLOWLIST.test(f.content));
    if (ssrf) {
      const m = USER_URL.exec(ssrf.content)!;
      out.push(issue("ABU-09", "Server fetches any address a user gives it", "The server requests an address taken from the user. Attackers use this to reach internal services and cloud metadata (server-side request forgery).", "Only allow http(s) addresses, resolve the host and block private and internal ranges, or use a fixed list of allowed sites.", { file: ssrf, index: m.index, match: m[0] }));
    }
    const usernames = /\busername\s+(text|varchar|citext)/i.test(ctx.files.filter((f) => /\.sql$/.test(f.path)).map((f) => f.content).join("\n")) || /username\s*:\s*z\./.test(all);
    if (usernames && !/reserved|blocked_?names|forbidden_?names|["']admin["']\s*,\s*["']support["']/i.test(all)) {
      out.push(issue("ABU-11", "Anyone can call themselves admin or support", "Usernames aren't checked against reserved words, so people can pose as your staff.", "Block names like admin, support, staff, help and your brand name.", { path: "package.json" }));
    }
    void uiFiles;
    return out;
  },
};
