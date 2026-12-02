// Written-up pages for the checks people search for most. Each one becomes
// /checks/<slug> and is listed in the sitemap. Every other check still gets a
// page at /checks/<id> built from the catalogue, kept out of search until it
// has a write-up here.
//
// House style: plain English, no em dashes, no promises that an app is
// "compliant", no legal advice. Say what the issue is, why it matters and how
// to fix it.

export type CheckGuide = {
  id: string;
  slug: string;
  /** The page heading, phrased the way people search. */
  title: string;
  /** Meta description, under about 155 characters. */
  description: string;
  what: string;
  why: string;
  fix: string[];
  /** A prompt to paste into an AI coding assistant. */
  prompt: string;
};

export const CHECK_GUIDES: CheckGuide[] = [
  // Secrets and keys
  {
    id: "KEY-01",
    slug: "api-keys-exposed-in-frontend-code",
    title: "API keys exposed in your front-end code",
    description: "Secret API keys in browser code or a public repo can be copied by anyone. How to find them, revoke them and move them server side.",
    what: "A secret key (OpenAI, Stripe secret, Supabase service role, Resend and so on) sits in code that runs in the browser, or in a public repository. AI builders often paste keys straight into components to get a feature working.",
    why: "Anything sent to the browser can be read by every visitor in seconds. Bots scan GitHub and live sites for keys around the clock, and a leaked AI or email key can run up a large bill or send spam in your name within hours.",
    fix: [
      "Revoke the key in the provider's dashboard and create a new one. Deleting it from the code is not enough.",
      "Store the new key as a server-only environment variable.",
      "Call the provider from a server route or edge function, never from the browser.",
      "Check your Git history too, since old commits still contain the old key.",
    ],
    prompt: "Find every secret API key in this codebase that is used in browser code or committed to the repo. Move each call to a server route that reads the key from a server-only environment variable, and list the keys I need to revoke.",
  },
  {
    id: "KEY-02",
    slug: "api-keys-in-git-history",
    title: "Deleted API keys still in your Git history",
    description: "Removing a key from your code doesn't remove it from Git. Old commits keep it readable. Here is how to deal with it properly.",
    what: "A key was committed at some point and later deleted, but it is still in an earlier commit. Anyone who can read the repository can read every past version of every file.",
    why: "If the repository is public, or ever becomes public, that key is exposed. Rewriting history is slow and unreliable once others have cloned the repo, so the key itself has to be treated as leaked.",
    fix: [
      "Revoke the key and issue a new one. This is the only fix that actually works.",
      "Keep the new key in environment variables, never in a file Git tracks.",
      "Turn on GitHub secret scanning and push protection so it can't happen again.",
    ],
    prompt: "List every secret that appears anywhere in this repository's Git history, which provider each belongs to, and whether it is still used in the current code, so I can revoke them.",
  },
  {
    id: "KEY-04",
    slug: "secrets-in-next-public-or-vite-variables",
    title: "Secrets in NEXT_PUBLIC_ or VITE_ environment variables",
    description: "Variables starting NEXT_PUBLIC_ or VITE_ are bundled into the browser. Putting a secret there ships it to every visitor.",
    what: "A secret is stored in an environment variable whose name starts with NEXT_PUBLIC_, VITE_, PUBLIC_ or similar. Those prefixes tell the build tool to copy the value into the JavaScript sent to browsers.",
    why: "The variable looks hidden in your settings, but its value ends up in plain text in your site's files. It is one of the most common ways AI-built apps leak keys.",
    fix: [
      "Rename the variable without the public prefix so it stays on the server.",
      "Move the code that uses it into a server route or function.",
      "Revoke and replace the key, because it has already been shipped.",
    ],
    prompt: "Find every environment variable with a public prefix (NEXT_PUBLIC_, VITE_, PUBLIC_, EXPO_PUBLIC_) that holds a secret. Rename it to a server-only variable and move the code that uses it to the server.",
  },
  {
    id: "KEY-05",
    slug: "default-or-guessable-secrets",
    title: "Default or guessable secrets in your app",
    description: "Weak or placeholder secrets like 'secret' or 'changeme' let anyone forge sessions or tokens. How to replace them safely.",
    what: "A signing secret, session key, webhook secret or API password is set to a common placeholder or fallback value like 'secret', 'changeme', 'dev-secret' or '123456' in your code or config.",
    why: "Attackers try well-known default secrets automatically. If a JWT or session signing secret can be guessed, anyone can forge valid login tokens and sign in as any user, including admins.",
    fix: [
      "Generate a random secret of at least 32 bytes for each key, for example with openssl rand -base64 32.",
      "Store the secret in an environment variable instead of hardcoding it or keeping a fallback string in code.",
      "Fail at startup if the required environment variable is missing rather than falling back to a default value.",
      "Rotate the old secret and invalidate existing sessions or tokens signed with it.",
    ],
    prompt: "Find any hardcoded, placeholder or fallback signing secrets, session keys or passwords (such as 'secret', 'changeme' or default fallback strings) in this codebase. Read them from required environment variables instead, throw a clear startup error if they are missing, and list which secrets need to be rotated.",
  },
  {
    id: "KEY-06",
    slug: "supabase-service-role-key-in-browser",
    title: "Supabase service role key used in the browser",
    description: "The Supabase service role key skips every security rule. In browser code it gives anyone full read and write access to your database.",
    what: "The admin database key, such as the Supabase service_role key or a Firebase admin credential, is used in browser code. The browser should only ever have the public anon key.",
    why: "The service role key bypasses row level security completely. Anyone who finds it can read, change or delete every row in every table, including other users' personal data.",
    fix: [
      "Rotate the service role key in Supabase straight away.",
      "Use the anon key in the browser and protect tables with row level security.",
      "Only use the service role key in server code that checks who is asking first.",
    ],
    prompt: "Find every place the Supabase service role key (or any admin database key) is used in browser code. Replace it with the anon key plus row level security, or move the operation to a server function that checks the user first.",
  },
  {
    id: "KEY-07",
    slug: "env-file-committed-to-git",
    title: ".env file committed to Git",
    description: "A committed .env file puts every secret your app uses into the repository. How to check, fix your .gitignore and rotate keys.",
    what: "A .env file with real values is tracked by Git, or .env is missing from .gitignore so it can be committed by accident.",
    why: ".env files usually hold every secret the app has: database, payments, email and AI keys. One commit exposes all of them at once.",
    fix: [
      "Add .env and .env.* to .gitignore, keeping .env.example for placeholders.",
      "Remove the file from Git with git rm --cached .env.",
      "Rotate every key that was in it.",
    ],
    prompt: "Check whether any .env file with real values is tracked by Git. Add the right patterns to .gitignore, untrack the files, create a .env.example with placeholder values, and list the keys I need to rotate.",
  },
  // Data exposure
  {
    id: "DAT-01",
    slug: "supabase-row-level-security-off",
    title: "Supabase tables with row level security turned off",
    description: "Without row level security, anyone with your public Supabase key can read or edit whole tables. How to check and fix it.",
    what: "One or more database tables have row level security (RLS) switched off. In Supabase the anon key is public by design, so RLS is what stops strangers reading your data.",
    why: "With RLS off, anyone can open your site, copy the anon key from the page and query the table directly. This is one of the most common serious issues in apps built with AI tools.",
    fix: [
      "Turn on RLS for every table in the public schema.",
      "Add policies so users can only read and edit their own rows, for example where user_id = auth.uid().",
      "Test as a signed-out visitor and as a second user to confirm you can't see others' data.",
    ],
    prompt: "Enable row level security on every table in this Supabase project and write policies so each user can only select, insert, update and delete their own rows. Explain any table that needs to stay public and why.",
  },
  {
    id: "DAT-02",
    slug: "supabase-rls-policy-using-true",
    title: "Row level security on but wide open",
    description: "An RLS policy of \"true\", or one that lets any signed-in user read every row, protects nothing. Here is what to look for.",
    what: "RLS is switched on, but a policy allows everything: USING (true), or any authenticated user can read every row. AI tools often write these to make an error go away.",
    why: "It looks secure in the dashboard, so it is easy to miss. In practice any visitor, or anyone who signs up, can read the whole table.",
    fix: [
      "Replace open policies with ones tied to the row's owner, such as auth.uid() = user_id.",
      "Make separate policies for select, insert, update and delete.",
      "Only keep a USING (true) policy on data that is meant to be public.",
    ],
    prompt: "Find every row level security policy that uses true or lets any authenticated user access all rows. Rewrite each one so users can only access rows they own, and tell me which tables are genuinely meant to be public.",
  },
  {
    id: "DAT-06",
    slug: "public-storage-bucket",
    title: "Public or listable storage buckets",
    description: "Public Supabase or S3 buckets can expose uploads like ID photos, invoices and private files to anyone who guesses or lists them.",
    what: "A storage bucket is public, can be listed, or has no access rules, so uploaded files can be fetched by anyone.",
    why: "Users upload things they expect to stay private: profile photos, documents, receipts. A public bucket can leak all of them, which is a personal data breach under GDPR.",
    fix: [
      "Make buckets private unless the files are truly meant for everyone.",
      "Add storage policies so users can only read their own files.",
      "Serve private files through short-lived signed URLs.",
    ],
    prompt: "Review every storage bucket in this project. Make private any bucket holding user uploads, add policies so users can only access their own files, and switch file links to short-lived signed URLs.",
  },
  {
    id: "DAT-09",
    slug: "idor-changing-id-shows-other-users-data",
    title: "Changing an ID shows another user's data",
    description: "If swapping an ID in a URL or request returns someone else's record, your app has an IDOR flaw. How to spot and fix it.",
    what: "An API or page loads a record by ID, such as /api/orders/123, without checking that the record belongs to the person asking. Changing the number shows someone else's data.",
    why: "It takes no skill to exploit: just change a number. It is the top item on the OWASP API security list and leads straight to a data breach.",
    fix: [
      "On the server, check the signed-in user owns the record before returning it.",
      "Use database rules (such as RLS) as a second layer of protection.",
      "Prefer random IDs (UUIDs) over counting numbers, but don't rely on them alone.",
    ],
    prompt: "Find every API route and server function that loads a record by an ID from the request. Add a check that the signed-in user owns or is allowed to see that record, and return 404 if not.",
  },
  {
    id: "DAT-12",
    slug: "api-returns-more-data-than-page-shows",
    title: "API returns more data than the page shows",
    description: "Returning full database rows sends hidden fields like emails, tokens or password hashes to every browser. How to select only what the screen needs.",
    what: "An API endpoint or server loader returns an entire database record (for example with select('*') or returning a full user object), even though the page only displays one or two fields like a display name.",
    why: "Anything in the JSON response is visible in browser developer tools, even if the page never renders it. Extra columns often include email addresses, phone numbers, internal flags, reset tokens or password hashes, turning a normal page view into a personal data leak.",
    fix: [
      "Select only the exact columns each screen needs in your database query instead of using select('*').",
      "Map records through an explicit response serializer or allowlist before sending JSON to the browser.",
      "Inspect your API responses in the browser network tab to confirm no private or internal fields appear.",
    ],
    prompt: "Find every API route, server action and database query that returns whole user or account records (such as select('*') or raw ORM objects) to the client. Restrict each query and JSON response to an explicit allowlist of only the fields the UI actually displays.",
  },
  {
    id: "DAT-10",
    slug: "permissions-checked-only-in-browser",
    title: "Permissions checked only in the browser",
    description: "Hiding a button doesn't stop someone calling the API. If access is only checked in the browser, anyone can get around it.",
    what: "The app decides who can see or do something in browser code, for example hiding the admin menu, but the server or database accepts the request from anyone.",
    why: "Anyone can open developer tools or call your API directly. Browser checks are for convenience; the real check has to happen on the server.",
    fix: [
      "Repeat every permission check on the server or in database rules.",
      "Treat everything sent from the browser as untrusted.",
    ],
    prompt: "Find every permission or role check that only happens in browser code. Add the same check on the server or in database rules for each action and data read it protects.",
  },
  {
    id: "DAT-13",
    slug: "firebase-rules-test-mode",
    title: "Firebase or Firestore rules left in test mode",
    description: "Firestore test mode rules let anyone read and write your whole database. How to tell, and what to replace them with.",
    what: "Firestore, Realtime Database or Firebase Storage rules allow reads and writes from anyone, often because they were left in test mode or set to allow if true.",
    why: "Open Firebase databases are found by automated scanners all the time. Anyone can download or wipe the data.",
    fix: [
      "Replace open rules with ones that require request.auth and check ownership.",
      "Use the Firebase rules simulator to test as signed-out and other users.",
    ],
    prompt: "Rewrite this project's Firebase security rules so every read and write requires a signed-in user and users can only access their own documents. Keep anything meant to be public read-only.",
  },
  // Cost abuse
  {
    id: "CST-01",
    slug: "ai-endpoint-without-authentication",
    title: "AI endpoints anyone can call without signing in",
    description: "An open AI endpoint lets strangers use your OpenAI or Anthropic credit. How to lock it down before it runs up a bill.",
    what: "A route that calls an AI model, such as /api/chat, works without signing in. Anyone who finds it can send it requests and you pay for each one.",
    why: "People actively look for open AI endpoints to get free model access. A single script can run up hundreds or thousands in usage overnight.",
    fix: [
      "Require a signed-in user on every AI route.",
      "Add a per-user rate limit and a daily usage cap.",
      "Set a spending limit in your AI provider's dashboard as a backstop.",
    ],
    prompt: "Find every route or function that calls an AI model. Require a signed-in user on each one, add a per-user rate limit and daily cap, and cap prompt and response length.",
  },
  {
    id: "CST-02",
    slug: "no-rate-limit-on-ai-endpoint",
    title: "No rate limit on AI endpoints",
    description: "Without a per-user limit, one account can burn through your AI budget. How to add rate limits and quotas.",
    what: "AI routes check that a user is signed in but don't limit how much each user can use them.",
    why: "Sign-ups are free, so one person or bot can create accounts and hammer the endpoint. Your bill grows with every request.",
    fix: [
      "Add a per-user rate limit, for example a set number of requests a minute.",
      "Add a daily or monthly quota per user or plan.",
      "Alert yourself when usage spikes.",
    ],
    prompt: "Add a per-user rate limit and a daily quota to every AI endpoint in this app, stored somewhere shared like the database or Redis, and return a clear error when the limit is hit.",
  },
  // Sign-in
  {
    id: "AUT-02",
    slug: "no-rate-limit-on-login",
    title: "No rate limit on login, sign-up or password reset",
    description: "Without limits, bots can guess passwords and spam reset emails. How to add rate limiting to your auth forms.",
    what: "Login, sign-up and password reset can be tried as many times as anyone likes.",
    why: "Attackers use leaked password lists to break into accounts, and bots can flood reset and sign-up emails, which costs money and hurts your email reputation.",
    fix: [
      "Limit attempts per IP address and per account.",
      "Add a bot check such as Cloudflare Turnstile on sign-up.",
      "Use your auth provider's built-in rate limits where it has them.",
    ],
    prompt: "Add rate limiting to login, sign-up and password reset in this app, per IP and per account, and add a bot check to the sign-up form.",
  },
  {
    id: "AUT-10",
    slug: "auth-checked-only-in-middleware",
    title: "Sign-in checked only in middleware",
    description: "Relying on Next.js middleware alone for auth is risky. A 2025 Next.js flaw let attackers skip it entirely.",
    what: "Pages and API routes rely only on middleware to check that the user is signed in, with no check in the route itself.",
    why: "In 2025 a Next.js vulnerability (CVE-2025-29927) let attackers skip middleware with a single header. Any app that only checked auth there was wide open.",
    fix: [
      "Check the session inside every protected route and server action.",
      "Keep middleware for redirects, not as the only line of defence.",
      "Keep Next.js up to date.",
    ],
    prompt: "Find every protected page, API route and server action that relies only on middleware for its sign-in check. Add a session check inside each one.",
  },
  // Payments
  {
    id: "PMT-01",
    slug: "stripe-webhook-signature-not-verified",
    title: "Stripe webhooks accepted without checking the signature",
    description: "If your webhook doesn't verify Stripe's signature, anyone can fake a payment and unlock paid features for free.",
    what: "The payment webhook endpoint processes events without verifying the provider's signature header.",
    why: "Anyone can send a fake \"payment succeeded\" event to your webhook URL and give themselves a paid plan.",
    fix: [
      "Verify every event with stripe.webhooks.constructEvent and your webhook signing secret.",
      "Use the raw request body when verifying.",
      "Reject any event that fails verification.",
    ],
    prompt: "Make the Stripe webhook handler verify the signature of every event using the raw request body and the webhook signing secret, and reject anything that fails.",
  },
  {
    id: "PMT-03",
    slug: "paid-features-unlocked-in-browser",
    title: "Paid features unlocked only in the browser",
    description: "If your paywall is only in browser code, users can unlock paid features for free. How to enforce plans on the server.",
    what: "The app decides whether someone has paid in browser code, so paid features are hidden but the server still serves them.",
    why: "Anyone can flip a value in developer tools or call the API directly and get paid features without paying.",
    fix: [
      "Store the user's plan on the server, set only by verified payment webhooks.",
      "Check the plan on the server before every paid action.",
    ],
    prompt: "Find every paid feature in this app and add a server-side check of the user's plan before it runs. Make sure the plan can only be changed by the verified payment webhook.",
  },
  // Privacy and GDPR
  {
    id: "PRV-01",
    slug: "missing-privacy-policy",
    title: "No privacy policy, or not linked where it needs to be",
    description: "If your app collects any personal data, you need a privacy policy linked from every page and your sign-up form. What it needs to cover.",
    what: "The app has no privacy policy, or it is not linked from every page, the sign-up form and the app store listing.",
    why: "GDPR requires you to tell people what you do with their data when you collect it, California law requires a policy for sites with California users, and app stores reject apps without one.",
    fix: [
      "Write a privacy policy that matches what your app actually collects and who you share it with.",
      "Link it in the footer of every page and next to the sign-up form.",
      "Add it to your app store listings.",
    ],
    prompt: "Look at what personal data this app collects and which services it sends data to, then draft a plain-English privacy policy page covering it, and link it from the footer and sign-up form.",
  },
  {
    id: "PRV-03",
    slug: "privacy-policy-doesnt-match-app",
    title: "Privacy policy doesn't match what your app does",
    description: "A privacy policy that leaves out trackers or vendors your app uses can count as misleading. How to keep them in sync.",
    what: "The app uses trackers, SDKs or services, such as analytics, ad pixels or AI APIs, that the privacy policy never mentions.",
    why: "Under GDPR processing must be transparent, and in the US the FTC treats a privacy policy that misdescribes your data use as deceptive. Template policies almost never match the app.",
    fix: [
      "List every service that receives user data and add each one to the policy.",
      "Update the policy whenever you add a new tool.",
    ],
    prompt: "List every third-party service, SDK and tracker this app sends user data to, compare it with the privacy policy, and update the policy so it names all of them and what each receives.",
  },
  {
    id: "PRV-11",
    slug: "no-account-deletion",
    title: "No way for users to delete their account",
    description: "GDPR gives users the right to erasure, and Apple and Google require in-app account deletion. How to add it properly.",
    what: "Users can sign up but there is no way to delete their account or export their data from inside the product.",
    why: "GDPR gives people the right to have their data erased and to take a copy of it. Apple and Google both reject apps that let you create an account but not delete it.",
    fix: [
      "Add a \"Delete account\" option in settings that deletes or anonymises the user's data.",
      "Cancel any subscriptions and remove files at the same time.",
      "Offer a data export, such as a JSON download.",
    ],
    prompt: "Add a delete account option to this app's settings that removes the user's data, files and sessions, cancels any subscription, and signs them out. Also add a download my data option.",
  },
  {
    id: "PRV-18",
    slug: "ico-data-protection-fee",
    title: "UK business not registered with the ICO",
    description: "Most UK businesses that handle personal data must pay the ICO data protection fee. Who needs to, and how to check.",
    what: "The business behind the app is in the UK, processes personal data and hasn't paid the ICO's data protection fee, or doesn't show its registration.",
    why: "Paying the fee is a legal requirement for most UK organisations that process personal data, including sole traders running an app. Not paying can lead to a fine.",
    fix: [
      "Use the ICO's online self-assessment to see if you need to pay.",
      "Register and pay on the ICO website. For most small businesses it is the lowest tier.",
      "Add your registration number to your privacy policy.",
    ],
    prompt: "Add my ICO registration number to this app's privacy policy and footer, in the section that says who the data controller is.",
  },
  {
    id: "PRV-22",
    slug: "user-data-sent-to-ai-without-disclosure",
    title: "User data sent to AI providers without telling users",
    description: "Sending user content to OpenAI, Anthropic or Google AI without saying so in your policy is a GDPR problem. What to disclose.",
    what: "The app sends user content or personal data to an AI model provider, but the privacy policy doesn't say so, there is no data processing agreement, or training opt-outs aren't set.",
    why: "Under GDPR an AI provider handling your users' data is a processor. You need to tell users, have a processing agreement in place and know whether the data is used for training.",
    fix: [
      "Name each AI provider in your privacy policy and say what data it receives.",
      "Accept the provider's data processing terms (most have them in their dashboard or terms).",
      "Check and set the provider's training and data retention options.",
    ],
    prompt: "List every place this app sends user data to an AI provider and what data is sent. Add a section to the privacy policy covering each provider, and remove any personal data that isn't needed in the prompts.",
  },
  // Cookies
  {
    id: "CKS-01",
    slug: "trackers-load-before-cookie-consent",
    title: "Analytics and trackers load before cookie consent",
    description: "Google Analytics, Meta Pixel and similar tools must wait for consent in the UK and EU. How to check yours and fix it.",
    what: "Analytics, advertising or social media scripts load and set cookies as soon as the page opens, before the visitor has clicked Accept.",
    why: "UK and EU law (PECR and the ePrivacy Directive) require consent before non-essential cookies or similar tracking. A banner that appears after the trackers have already fired doesn't count.",
    fix: [
      "Only load tracking scripts after the visitor accepts.",
      "If you use Google tools, set up Consent Mode with everything denied by default.",
      "Check in your browser's network tab that nothing tracks before you click Accept.",
    ],
    prompt: "Find every analytics, advertising and tracking script in this app and make sure none of them load or set cookies until the visitor accepts in the cookie banner. Set Google Consent Mode to denied by default if Google tags are used.",
  },
  {
    id: "CKS-02",
    slug: "no-cookie-banner",
    title: "Using trackers with no cookie banner",
    description: "If your site uses analytics or ad cookies, UK and EU visitors need to be asked first. When you need a cookie banner.",
    what: "The site uses non-essential cookies or trackers, such as analytics or ad pixels, but has no consent banner at all.",
    why: "Consent is required in the UK and EU before setting non-essential cookies. Regulators in both have fined sites over cookie consent.",
    fix: [
      "Add a consent banner with equal Accept and Reject options.",
      "Or remove the trackers, or switch to cookieless analytics that may not need consent.",
    ],
    prompt: "Add a cookie consent banner to this app with Accept all and Reject all buttons of equal prominence, per-category choices, and a link to change choices later. Load trackers only after consent.",
  },
  {
    id: "CKS-03",
    slug: "cookie-banner-no-reject-button",
    title: "Cookie banner with no Reject all button",
    description: "UK and EU regulators expect Reject to be as easy as Accept. Banners that hide it are a common target for complaints.",
    what: "The cookie banner has a big Accept button but no Reject all on the first screen, or Reject is hidden behind settings or styled to be easy to miss.",
    why: "Consent only counts if refusing is as easy as accepting. The ICO and France's CNIL have both made this a focus, and CNIL has fined companies for it.",
    fix: [
      "Put Accept all and Reject all side by side on the first screen.",
      "Give them the same size and styling.",
    ],
    prompt: "Update the cookie banner so Reject all sits next to Accept all on the first screen with the same size and styling.",
  },
  {
    id: "CKS-06",
    slug: "trackers-fire-after-reject",
    title: "Trackers still fire after the visitor rejects",
    description: "If clicking Reject doesn't actually stop tracking, the banner is just decoration. How to test your consent setup.",
    what: "The visitor clicks Reject, but analytics or ad scripts still load or send data.",
    why: "It is worse than having no banner, because the site tells people they have a choice and then ignores it. That can breach consent rules and consumer protection law.",
    fix: [
      "Wire every tracking script to the consent choice, not just some of them.",
      "Test by rejecting, then checking the network tab and cookies.",
    ],
    prompt: "Check that every tracking script in this app respects the cookie banner's Reject choice, including tags loaded by a tag manager, and fix any that still load after rejecting.",
  },
  {
    id: "CKS-15",
    slug: "session-replay-without-consent",
    title: "Session replay recording visitors without consent",
    description: "Tools like Hotjar, Clarity and LogRocket record what visitors do. Without consent and masking, that is a privacy risk.",
    what: "A session replay or heatmap tool records visitors before they consent, or captures what they type into forms, including passwords or card details.",
    why: "Recording sessions without consent breaks cookie rules in the UK and EU, and in California session replay has been the basis of wiretapping lawsuits. Capturing typed form fields can leak sensitive data.",
    fix: [
      "Only start recording after consent.",
      "Turn on input masking for every form field.",
      "Exclude sign-in, payment and settings pages from recording.",
    ],
    prompt: "Make the session replay tool in this app start only after cookie consent, mask all form inputs, and skip sign-in, payment and account pages.",
  },
  // Payments and consumer law
  {
    id: "PAY-05",
    slug: "14-day-right-to-cancel-digital-products",
    title: "14-day right to cancel not handled for digital products",
    description: "UK and EU buyers usually get 14 days to cancel. For instant digital access you need their consent and acknowledgement first.",
    what: "The checkout doesn't explain the 14-day right to cancel, or gives immediate digital access without the buyer agreeing to start now and acknowledging they lose that right.",
    why: "If you don't get that consent and acknowledgement, a UK or EU customer can still cancel within 14 days and may be owed a full refund, even after using the product.",
    fix: [
      "Explain the right to cancel before payment.",
      "Add a tick box asking the buyer to start access now and acknowledge they lose the right to cancel once it starts.",
      "Confirm this in the order confirmation email.",
    ],
    prompt: "Add a required tick box to this app's checkout where the buyer asks for immediate access and acknowledges they lose their 14-day right to cancel, store the consent, and include it in the confirmation email.",
  },
  {
    id: "PAY-07",
    slug: "auto-renewal-terms-not-shown",
    title: "Auto-renewal terms not shown before payment",
    description: "Subscriptions must say clearly that they renew, how much and how to cancel, before taking card details. What to show.",
    what: "The checkout doesn't clearly show that the plan renews automatically, the price, how often and how to cancel, before card details are entered.",
    why: "US law (ROSCA and California's automatic renewal law) and UK and EU consumer law all require this. Unclear renewals are a top cause of chargebacks and complaints.",
    fix: [
      "Show the renewal price, frequency and how to cancel right next to the pay button.",
      "Send a confirmation email that repeats the terms.",
      "Make cancelling online as easy as signing up.",
    ],
    prompt: "Add clear auto-renewal terms next to the payment button in this app's checkout (price, how often it renews and how to cancel), and include the same terms in the confirmation email.",
  },
  // AI rules
  {
    id: "AIX-01",
    slug: "chatbot-doesnt-say-its-ai",
    title: "Chatbot doesn't tell users it's an AI",
    description: "The EU AI Act and several US laws require chatbots to tell people they're talking to AI. What a good disclosure looks like.",
    what: "A chatbot, support agent or voice assistant talks to users without making clear that it is an AI.",
    why: "From August 2026 the EU AI Act requires people to be told when they are interacting with an AI system, unless it is obvious. California and other US states have their own bot disclosure laws.",
    fix: [
      "Say it is an AI at the start of every conversation, for example \"You're chatting with an AI assistant\".",
      "Keep a visible label in the chat window.",
      "Offer a way to reach a human if you can.",
    ],
    prompt: "Add a clear AI disclosure to every chatbot or AI assistant in this app: a label in the chat window and an opening message saying the user is talking to an AI.",
  },
  // App stores
  {
    id: "APP-04",
    slug: "app-store-account-deletion-requirement",
    title: "App lets users sign up but not delete their account",
    description: "Apple and Google Play both require apps that allow account creation to allow deletion inside the app. How to meet the rule.",
    what: "The mobile app lets people create an account but has no way to delete it from inside the app.",
    why: "Apple's guideline 5.1.1(v) and Google Play's account deletion policy both require in-app deletion. Apps without it are rejected or removed.",
    fix: [
      "Add a delete account option in the app's settings.",
      "For Google Play, also publish a web page where people can request deletion and add its link to the Data safety form.",
    ],
    prompt: "Add an in-app delete account option to this mobile app that deletes the user's data and sessions, and create a public web page where users can request account deletion.",
  },
  // Accessibility
  {
    id: "ACC-02",
    slug: "form-fields-without-labels",
    title: "Form fields with no labels",
    description: "Placeholder text isn't a label. Screen reader users can't tell what unlabelled fields are for. How to fix your forms.",
    what: "Inputs on sign-up, login, checkout or contact forms have no proper label, often only placeholder text.",
    why: "Screen readers announce the label, not the placeholder, so blind users can't tell what to type. It fails WCAG, which accessibility laws in the UK, EU and US point to, including the European Accessibility Act for many online services since June 2025.",
    fix: [
      "Give every input a visible label linked with the for and id attributes.",
      "Keep placeholders for examples only.",
    ],
    prompt: "Give every form field in this app a proper visible label linked to its input, and make sure error messages are linked to their fields and announced to screen readers.",
  },
  // Abuse and email spoofing
  {
    id: "ABU-07",
    slug: "missing-email-authentication-spf-dkim-dmarc",
    title: "Your domain can be spoofed in email (missing SPF, DKIM or DMARC)",
    description: "Without SPF, DKIM and DMARC records, anyone can send fake emails that look like they came from your domain. How to add them in DNS.",
    what: "Your domain is missing SPF, DKIM or DMARC DNS records, or its DMARC policy is left unset. Email providers have no way to check whether a message claiming to be from your domain actually came from you.",
    why: "Phishing attackers can send fake password resets, invoices or login warnings that appear to come from your brand. Legitimate emails from your app are also much more likely to land in spam folders.",
    fix: [
      "Add an SPF TXT record in your DNS listing the mail services allowed to send for your domain (such as Resend, Postmark or Google Workspace).",
      "Turn on DKIM signing in your email provider and publish the CNAME or TXT records it gives you.",
      "Add a _dmarc TXT record starting with v=DMARC1; p=none; rua=mailto:dmarc@yourdomain.com, then tighten the policy to p=quarantine or p=reject once reports look clean.",
    ],
    prompt: "List every email service this app uses to send mail from our domain, then write the exact SPF, DKIM and DMARC DNS records we need to publish and a short checklist to verify them.",
  },
];

const BY_ID = new Map(CHECK_GUIDES.map((g) => [g.id, g]));
const BY_SLUG = new Map(CHECK_GUIDES.map((g) => [g.slug, g]));

export function guideForCheck(id: string): CheckGuide | undefined {
  return BY_ID.get(id);
}

export function guideBySlug(slug: string): CheckGuide | undefined {
  return BY_SLUG.get(slug);
}

/** The page address for a check: its write-up slug, or its lowercased ID. */
export function checkPath(id: string): string {
  return `/checks/${BY_ID.get(id)?.slug ?? id.toLowerCase()}`;
}
