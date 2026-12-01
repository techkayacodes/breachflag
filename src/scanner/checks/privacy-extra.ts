import type { Check, Finding } from "../types";
import { anyIn, at, code, findIn } from "./helpers";
import { detectVendors } from "./detect";

// Privacy, cookie and tracking checks beyond the basics.

const PRETICK =
  /<input\b[^>]*type=["']checkbox["'][^>]*\b(defaultChecked|checked)\b(?!\s*=\s*\{\s*false\s*\})[^>]*>/gi;

const CHAT_WIDGETS: { name: string; pattern: RegExp }[] = [
  { name: "Intercom", pattern: /widget\.intercom\.io|@intercom\/messenger-js-sdk|react-use-intercom|Intercom\(\s*["']boot/ },
  { name: "Crisp", pattern: /client\.crisp\.chat|crisp-sdk-web|\$crisp/ },
  { name: "Drift", pattern: /js\.driftt\.com|drift\.load/ },
  { name: "Tawk.to", pattern: /embed\.tawk\.to|@tawk\.to/ },
  { name: "Tidio", pattern: /code\.tidio\.co/ },
  { name: "LiveChat", pattern: /cdn\.livechatinc\.com|@livechat\/widget/ },
  { name: "HubSpot chat", pattern: /js(-[a-z0-9]+)?\.hs-scripts\.com|HubSpotConversations/ },
  { name: "Zendesk", pattern: /static\.zdassets\.com|zE\(\s*["']messenger/ },
  { name: "Chatwoot", pattern: /chatwootSDK|\/packs\/js\/sdk\.js/ },
  { name: "Voiceflow", pattern: /cdn\.voiceflow\.com|voiceflow\.chat\.load/ },
  { name: "Botpress", pattern: /cdn\.botpress\.cloud/ },
  { name: "Freshchat", pattern: /wchat(\.[a-z0-9-]+)?\.freshchat\.com|react-freshchat|@freshworks\/freshchat|fcWidget\.init\s*\(/ },
  { name: "Olark", pattern: /static\.olark\.com|olark\.identify\s*\(/ },
  { name: "Gorgias", pattern: /config\.gorgias\.(chat|io)|GorgiasChat\.init\s*\(/ },
  { name: "Help Scout Beacon", pattern: /beacon-v2\.helpscout\.net|react-helpscout-beacon|\bBeacon\(\s*["']init["']/ },
];

const EMBEDS: { name: string; pattern: RegExp }[] = [
  { name: "YouTube videos", pattern: /(www\.)?youtube\.com\/embed\/|react-youtube|react-lite-youtube-embed/ },
  { name: "Google Maps", pattern: /google\.com\/maps\/embed|maps\.googleapis\.com\/maps\/api\/js|@react-google-maps|@vis\.gl\/react-google-maps/ },
  { name: "Google Fonts loaded from Google", pattern: /fonts\.googleapis\.com|fonts\.gstatic\.com/ },
  { name: "Vimeo videos", pattern: /player\.vimeo\.com/ },
  { name: "X (Twitter) embeds", pattern: /platform\.twitter\.com\/widgets\.js|react-twitter-embed/ },
  { name: "Instagram embeds", pattern: /instagram\.com\/embed\.js|instagram\.com\/p\/[^"']+\/embed/ },
  { name: "Calendly", pattern: /assets\.calendly\.com|react-calendly/ },
  { name: "Spotify embeds", pattern: /open\.spotify\.com\/embed\// },
  { name: "SoundCloud embeds", pattern: /w\.soundcloud\.com\/player/ },
  { name: "TikTok embeds", pattern: /tiktok\.com\/embed(\.js|\/)/ },
  { name: "Loom videos", pattern: /loom\.com\/embed\// },
  { name: "Figma embeds", pattern: /figma\.com\/embed/ },
  { name: "CodePen embeds", pattern: /codepen\.io\/[^"'\s]+\/embed|cpwebassets\.codepen\.io\/assets\/embed/ },
];

export const privacyExtraCheck: Check = {
  name: "privacy-extra",
  ids: ["PRV-05", "PRV-25", "PRV-26", "PRV-30", "CKS-12", "CKS-16", "CKS-18", "CKS-20"],
  run(ctx) {
    const findings: Finding[] = [];
    const files = code(ctx);
    const { vendors, hasConsentTool } = detectVendors(ctx);
    const trackers = vendors.filter((v) => ["analytics", "advertising", "session-replay"].includes(v.kind));

    // PRV-05: consent, terms or data-sharing boxes ticked in advance.
    for (const f of files) {
      for (const m of f.content.matchAll(PRETICK)) {
        const around = f.content.slice(Math.max(0, (m.index ?? 0) - 300), (m.index ?? 0) + 300);
        if (/(marketing|newsletter|offers|promotion)/i.test(around)) continue; // MKT-03 covers these
        if (!/(consent|agree|accept|terms|privacy|share|partners|third.part)/i.test(around)) continue;
        findings.push(
          at(
            {
              checkId: "PRV-05",
              severity: "high",
              title: "Consent box is ticked by default",
              detail:
                "A box asking people to agree or consent starts ticked. Consent only counts if people actively give it, so a pre-ticked box isn't valid consent.",
              fix: "Leave the box unticked and only treat it as consent when the person ticks it themselves.",
            },
            { file: f, index: m.index ?? 0, match: m[0] },
          ),
        );
        break;
      }
    }

    // PRV-25: personal data in links, logs or analytics events.
    const inUrl = findIn(files, /[?&](email|phone|mobile|full_?name|dob|date_?of_?birth|address|postcode)=\$?\{?/i);
    const inLogs = findIn(files, /console\.(log|info|debug|error)\([^)]*\b(password|passcode|ssn|card_?number|cvv)\b/i);
    const inEvents = findIn(
      files,
      /\b(gtag\(\s*["']event["']|posthog\.capture|mixpanel\.track|analytics\.track|amplitude\.track|fbq\(\s*["']track)[^;]{0,300}\b(email|phone|full_?name|address)\s*:/i,
    );
    const pii = inLogs ?? inEvents ?? inUrl;
    if (pii) {
      findings.push(
        at(
          {
            checkId: "PRV-25",
            severity: "med",
            title: inLogs
              ? "Sensitive data written to logs"
              : inEvents
                ? "Personal data sent in analytics events"
                : "Personal data put in web addresses",
            detail: inLogs
              ? "Passwords or payment details are written to the console or logs, where they can be read by anyone with log access and are often kept for months."
              : inEvents
                ? "An analytics event includes an email, phone number, name or address. Analytics tools aren't meant to hold this, and it usually breaks their terms too."
                : "A web address carries personal details such as an email or phone number. Addresses are saved in browser history, server logs and analytics, and get shared by referrers.",
            fix: inLogs
              ? "Remove sensitive values from log lines, or replace them with a short masked version."
              : inEvents
                ? "Send an anonymous user ID instead of personal details, and keep personal data in your own database."
                : "Send personal details in the body of a POST request, not in the address.",
          },
          pii,
        ),
      );
    }

    // PRV-26: every column of a user table sent to the browser.
    const clientFiles = files.filter(
      (f) => /["']use client["']/.test(f.content) || /(^|\/)(src\/)?(components|pages|screens|views|hooks)\//.test(f.path),
    );
    const selectAll = findIn(
      clientFiles,
      /\.from\(\s*["'`](users?|profiles?|accounts?|customers?|members?|people|contacts?)["'`]\s*\)\s*\.select\(\s*(["'`]\*["'`])?\s*\)/i,
    );
    if (selectAll) {
      findings.push(
        at(
          {
            checkId: "PRV-26",
            severity: "high",
            title: "Whole user records loaded in the browser",
            detail:
              "The app asks the database for every column of a user table from code that runs in the browser. Anyone can open developer tools and see fields your screens never show, and if row rules are loose, other people's records too.",
            fix: 'Select only the columns the screen needs, for example .select("id, display_name, avatar_url"), and make sure row level security limits rows to the signed-in user.',
          },
          selectAll,
        ),
      );
    }

    // PRV-30: Global Privacy Control ignored while trackers run.
    const ads = trackers.filter((v) => v.kind === "advertising" || v.kind === "session-replay");
    if (ads.length > 0 && !anyIn(files, /globalPrivacyControl|sec-gpc/i)) {
      findings.push({
        checkId: "PRV-30",
        severity: "med",
        title: "Global Privacy Control signal not honoured",
        detail: `The app runs ${ads.map((v) => v.name).join(", ")} but never checks the Global Privacy Control signal some browsers send. If you have users in California, Colorado, Connecticut or about ten other US states, you must treat it as an opt-out of sale and sharing.`,
        fix: "Check navigator.globalPrivacyControl before loading advertising or tracking tools, and treat true as \"do not sell or share\". If you have no US users, you can ignore this.",
      });
    }

    // CKS-12: fingerprinting or tracking IDs kept in local storage.
    const fp = findIn(files, /@fingerprintjs\/|fingerprintjs2|clientjs|@thumbmarkjs\/|thumbmarkjs/);
    const lsId = findIn(
      files,
      /localStorage\.setItem\(\s*["'`][^"'`]*(visitor|device|tracking|anon|fingerprint|_ga|client_?id|uid)[^"'`]*["'`]/i,
    );
    const storage = fp ?? (hasConsentTool ? undefined : lsId);
    if (storage) {
      findings.push(
        at(
          {
            checkId: "CKS-12",
            severity: "med",
            title: fp ? "Browser fingerprinting in use" : "Tracking ID stored in the browser without consent",
            detail:
              "Cookie rules don't just cover cookies. Fingerprinting, and IDs stored in local storage to recognise visitors, need consent in the same way.",
            fix: "Only set tracking IDs or run fingerprinting after the visitor accepts in your consent banner, or remove them.",
          },
          storage,
        ),
      );
    }

    // CKS-16: chat widgets that send conversations to another company.
    const chats = CHAT_WIDGETS.filter((c) => files.some((f) => c.pattern.test(f.content)));
    if (chats.length > 0) {
      findings.push({
        checkId: "CKS-16",
        severity: "high",
        title: `Chat widget sends conversations to ${chats.map((c) => c.name).join(", ")}`,
        detail:
          "Chat messages go to another company. Visitors should be told before they start typing. In the US, chat widgets with no notice have led to a wave of wiretapping claims.",
        fix: "Show a short line above the chat box saying who provides the chat and that messages may be recorded, link your privacy policy, and name the provider in it.",
      });
    }

    // CKS-18: what signed-in users watch shared with ad platforms.
    const video = anyIn(files, /<video\b|react-player|@mux\/|player\.vimeo\.com|youtube\.com\/embed|video\.js|hls\.js/i);
    const adPixel = vendors.some((v) => v.name === "Meta Pixel" || v.name === "TikTok Pixel");
    const login = anyIn(files, /\b(signIn|signInWith\w+|getUser|useUser|useSession)\b/);
    if (video && adPixel && login) {
      findings.push({
        checkId: "CKS-18",
        severity: "med",
        title: "Video viewing may be shared with ad platforms",
        detail:
          "The app plays video to signed-in users and runs an advertising pixel. If the pixel reports which videos a person watched, US video privacy law allows claims of $2,500 per person.",
        fix: "Don't send video titles or page addresses of video pages to ad pixels, or get separate, specific consent for it.",
      });
    }

    // CKS-20: third-party embeds that contact other companies before consent.
    if (!hasConsentTool) {
      const embeds = EMBEDS.filter((e) => ctx.files.some((f) => !/\.(md|txt)$/.test(f.path) && e.pattern.test(f.content)));
      const nocookie = anyIn(files, /youtube-nocookie\.com/);
      const list = embeds.filter((e) => !(e.name.startsWith("YouTube") && nocookie));
      if (list.length > 0) {
        findings.push({
          checkId: "CKS-20",
          severity: "med",
          title: "Embedded content contacts other companies before consent",
          detail: `Your pages load ${list.map((e) => e.name).join(", ")}. These send the visitor's IP address, and often set cookies, before they've agreed to anything.`,
          fix: "Show a placeholder with a \"Load video\" or \"Show map\" button, use youtube-nocookie.com for YouTube, and self-host fonts (next/font does this for you).",
        });
      }
    }

    return findings;
  },
};

