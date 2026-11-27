import type { Check, Finding } from "../types";
import { appKind, code } from "./helpers";
import { detectVendors } from "./detect";
import { first, issue, legal, legalText, siteText, uiFiles } from "./kit";
import { detectProfile } from "@/coverage/profile";

// Children, user content, app store rules, licences and sector claims.

const AGE_QUESTION = /(date of birth|dob|birth_?date|birthYear|age_?gate|how old are you|enter your (age|birthday)|select (your )?age)/i;
const LEADING_AGE = /(i am (over )?1[38]|i'?m (over )?1[38]|confirm (you are|you'?re) (over )?1[38]|are you (over )?1[38])/i;
const PARENT_CONSENT = /(parent(al)? (consent|permission|approval|email)|guardian (consent|email)|verify (you are|you'?re) (a|the) parent|coppa consent)/i;
const KID_MEDIA = /(getUserMedia|ImagePicker|launchCamera|expo-image-picker|expo-camera|MediaRecorder|<input[^>]*type=["']file["'][^>]*accept=["'][^"']*(image|audio|video))/i;
const GEO_DEFAULT_ON = /(share_?location|location_?sharing|geolocation)\s*[:=]\s*true|watchPosition\(|getCurrentPosition\(/;
const BLOCK_REPORT = /(block(ed)?_?users?|blockUser|report(ed)?_?(user|post|content|message)|reportUser|reportPost|flag(ged)?_?content|\breports?\b.*\btable\b|create table[^(]*\b(reports|blocks|flags)\b)/i;
const ADMIN_DELETE = /(delete|remove|hide|takedown|moderate)[_ -]?(post|comment|message|content|review|user)|from\(["'](posts|comments|messages|reviews)["']\)\s*\.(delete|update)\(|moderation_?(queue|status)|is_?hidden|status\s*[:=]\s*["'](removed|hidden|rejected)["']/i;
const REMOVAL_NOTICE = /(your (post|content|comment|account) (has been|was) (removed|hidden|suspended)|statement of reasons|reason_?for_?removal|removal_?reason|moderation_?reason)/i;
const SELLER_DETAILS = /(business_?name|company_?number|trader_?(details|status)|seller_?(address|registration)|vat_?number|kyc|verification_?status)/i;
const REVIEW_CHECKS = /(verified[_ ]?(purchase|buyer|review)|review_?moderation|is_?verified|fake review|flag(ged)?_?review)/i;
const PRIVACY_MANIFEST = /PrivacyInfo\.xcprivacy$/;
const LOGIN_WALL = /(if\s*\(\s*!\s*(session|user|isSignedIn|isAuthenticated|currentUser)\s*\)\s*(return\s*)?(<Redirect\s+href=["']\/?\(?(auth|login|sign-?in)|navigation\.(navigate|replace)\(["'](Login|SignIn|Auth))|initialRouteName\s*=\s*["'](Login|SignIn|Auth|Welcome)["'])/;
const IOS_EXTERNAL_PAY = /(checkout\.stripe\.com|buy\.stripe\.com|stripe\.redirectToCheckout|createCheckoutSession|Linking\.openURL\([^)]*(checkout|pricing|upgrade|subscribe))/i;
const IAP = /(react-native-purchases|react-native-iap|expo-in-app-purchases|expo-iap|StoreKit)/;
const WEBVIEW_ONLY = /(<WebView\b[^>]*source=\{\{\s*uri\s*:\s*["']https?:\/\/)|("server"\s*:\s*\{\s*"url"\s*:\s*"https?:\/\/)|(server\s*:\s*\{\s*url\s*:\s*["']https?:\/\/)/;
const AI_PERMISSION = /(consent|agree|allow|permission)[^.]{0,80}(ai|openai|anthropic|gemini|artificial intelligence)|(ai|artificial intelligence)[^.]{0,80}(consent|agree|allow|permission)/i;
const GOOGLE_SCOPES = /https:\/\/www\.googleapis\.com\/auth\/(gmail|drive(?!\.file)|calendar|contacts|youtube)[\w.]*/;
const STOCK_HOTLINK = /(media\.gettyimages\.com|images\.shutterstock\.com|image\.shutterstock\.com|istockphoto\.com\/photos|adobestock\.com|alamy\.com\/[^"']*\.(jpg|png))/i;
const LOGO_WALL = /(trusted by|used by|as seen|our (customers|clients|partners)|featured in)[\s\S]{0,600}(logos?\/|\/brands?\/|\b(google|microsoft|amazon|apple|meta|netflix|spotify|airbnb|stripe|shopify|uber|nike|coca-?cola|bbc|forbes|techcrunch)\b[^<]{0,20}\.(svg|png))/i;
const GPL_HEADER = /SPDX-License-Identifier:\s*(A?GPL|LGPL)[-\w.+]*|GNU (Affero )?General Public License/;
const CURE_CLAIM = /\b(cures?|treats?|prevents?|heals?|reverses?|eliminates?) (your |the )?(anxiety|depression|diabetes|cancer|insomnia|adhd|ptsd|disease|illness|condition|pain|obesity|eczema|acne)\b/i;
const FIN_PROMO = /\b(invest(ing|ment)?|returns? of \d+%|guaranteed returns?|passive income|crypto(currency)?|trading signals?|earn \d+% (apy|interest))\b/i;
const RISK_WARNING = /(capital (is|at) risk|you (may|could) lose (some|all|money)|investments? can (go down|fall)|don'?t invest unless you'?re prepared to lose|past performance)/i;
const RECORDING = /(MediaRecorder|getDisplayMedia|recall\.ai|recall_bot|assemblyai|deepgram|whisper|transcri(be|ption)|record(ing)?\s*(=|:)\s*true|startRecording)/i;
const RECORDING_NOTICE = /(this (call|meeting) (is|may be) (being )?recorded|recording (notice|consent|disclosure)|let (everyone|participants) know|notify (all )?participants)/i;

export const platformRulesCheck: Check = {
  name: "platform-rules",
  ids: [
    "KID-01", "KID-06", "KID-07", "KID-08", "KID-09", "KID-14", "KID-15", "KID-16", "KID-17",
    "UGC-04", "UGC-10", "UGC-13", "UGC-18",
    "APP-02", "APP-05", "APP-07", "APP-09", "APP-12", "APP-14", "APP-17", "APP-24",
    "IPL-01", "IPL-07", "IPL-09",
    "SCT-05", "SCT-07", "SCT-19",
  ],
  run(ctx) {
    const out: Finding[] = [];
    const files = code(ctx);
    const ui = uiFiles(ctx);
    const all = files.map((f) => f.content).join("\n");
    const words = siteText(ctx);
    const terms = legalText(ctx, "terms");
    const profile = detectProfile(ctx);
    const kind = appKind(ctx);
    const { vendors } = detectVendors(ctx);
    const ads = vendors.filter((v) => v.kind === "advertising");
    const anyFile = { path: ui[0]?.path ?? files[0]?.path ?? "package.json" };

    // Children
    const ageQ = first(ui, AGE_QUESTION);
    const leading = first(ui, LEADING_AGE);
    if (profile.kids) {
      if (!files.some((f) => PARENT_CONSENT.test(f.content))) {
        out.push(issue("KID-01", "No parental consent for children's data", "Services aimed at under-13s need verifiable parental consent before collecting personal data (COPPA), and UK and EU rules set similar ages.", "Add a parent consent step (for example a parent's email with a confirmation link or a small card check) before a child can sign up.", anyFile));
      }
      const media = first(files, KID_MEDIA);
      if (media && !files.some((f) => PARENT_CONSENT.test(f.content))) {
        out.push(issue("KID-06", "Children can upload photos, voice or video", "Photos, voice and video of children are personal data needing parental consent, and the US now treats children's biometrics strictly.", "Ask for parental consent before uploads, or remove upload features for children.", media));
      }
      if (ads.length) {
        out.push(issue("KID-16", "Ad tracking in an app aimed at children", `${ads.map((v) => v.name).join(", ")} is used in an app that looks aimed at children. Profiling-based ads to minors are banned under the EU DSA and the UK Children's Code.`, "Remove ad pixels and personalised ads for children.", anyFile));
      }
      if ((profile.payments || kind.mobile) && !/(parental (gate|control)|ask (a )?parent|grown[- ]?up)/i.test(all)) {
        out.push(issue("KID-17", "Purchases without a parental gate", "Children shouldn't be able to buy things without a parent's involvement. App stores require a parental gate for kids' apps.", "Add a parental gate (a question only adults can answer) before any purchase or external link.", anyFile));
      }
    }
    if (profile.accounts && !profile.kids) {
      if (!ageQ && leading) {
        out.push(issue("KID-07", "Age question leads to the answer", "\"I am over 18\" tick boxes invite children to lie. Mixed-audience services should ask for age in a neutral way.", "Ask for date of birth or year of birth without saying what age is needed.", leading));
      }
      if (!ageQ && !leading && /(18|eighteen|13|thirteen|sixteen|16) (years|or older|\+)/.test(terms)) {
        out.push(issue("KID-08", "Age limit only in the terms", "Your terms set a minimum age, but sign-up doesn't check it. A line in the terms isn't an age control.", "Ask for age at sign-up, and stop or limit accounts under the minimum.", { path: legal(ctx, "terms")[0]?.file.path ?? anyFile.path }));
      }
      const geo = first(files, GEO_DEFAULT_ON);
      if (!ageQ && (geo || profile.ugc)) {
        out.push(issue("KID-09", "No Children's Code protections", "If under-18s are likely to use the app, the UK Children's Code expects high-privacy defaults, location off by default and no nudges. We found no age check and features that need these protections.", "Add an age check, and for under-18s keep profiles private, location off and messaging from strangers off.", geo ?? anyFile));
      }
    }
    if (profile.adult && !ageQ) {
      out.push(issue("KID-14", "Adult content without an age check", "Under the UK Online Safety Act, sites with pornographic or similar content must use highly effective age checks. Self-declaration isn't enough.", "Use an age assurance provider (photo ID, facial age estimation, card checks) before showing the content.", first(files, /nsfw|adult content|18\+ only|explicit/i) ?? anyFile));
    }
    if ((profile.kids || !ageQ) && profile.ugc && /message|chat|dm\b|direct message/i.test(all) && !BLOCK_REPORT.test(all)) {
      out.push(issue("KID-15", "Strangers can message users with no block or report", "If children can use the app, unknown adults messaging them is one of the main risks Ofcom expects you to manage.", "Add block and report buttons on profiles and messages, and turn off messages from strangers for under-18s.", anyFile));
    }

    // User content
    if (profile.ugc) {
      if (!files.some((f) => ADMIN_DELETE.test(f.content)) && !ctx.files.some((f) => /\.sql$/.test(f.path) && ADMIN_DELETE.test(f.content))) {
        out.push(issue("UGC-04", "No way to take down reported content", "You must be able to remove illegal content quickly once it's reported. We found no admin or moderation route to remove posts.", "Add an admin action to hide or delete any post or account, and a way to record why.", anyFile));
      }
      if (!REMOVAL_NOTICE.test(all)) {
        out.push(issue("UGC-10", "Users aren't told why content is removed", "Under the EU Digital Services Act, users must get a statement of reasons when their content is removed or their account limited.", "When you remove content or suspend an account, notify the user with the reason and how to appeal.", anyFile));
      }
      if (!BLOCK_REPORT.test(all) && kind.mobile) {
        out.push(issue("APP-12", "App with user content has no report or block", "Apple and Google require apps with user content to let people report content, block users and filter abuse.", "Add report and block buttons and a way to filter offensive content.", anyFile));
      }
    }
    if (profile.marketplace && !SELLER_DETAILS.test(all)) {
      out.push(issue("UGC-13", "Marketplace doesn't collect sellers' business details", "EU rules require marketplaces to collect and check business sellers' details and show them to buyers.", "Collect each business seller's name, address, registration and contact details, check them, and show them on their listings.", anyFile));
    }
    if (profile.reviews && !REVIEW_CHECKS.test(all)) {
      out.push(issue("UGC-18", "No steps to stop fake reviews", "UK law since April 2025 requires sites that show reviews to take steps to prevent and remove fake ones.", "Mark reviews from verified buyers, add a way to flag reviews, and publish a short review policy.", first(ui, /reviews?|ratings?|testimonials?/i) ?? anyFile));
    }

    // App stores
    if (kind.ios) {
      const sdkDeps = Object.keys(ctx.packageJson?.dependencies ?? {}).filter((d) => /firebase|analytics|sentry|amplitude|mixpanel|segment|posthog|facebook|appsflyer|branch|onesignal/i.test(d));
      if (sdkDeps.length && !ctx.allPaths.some((p) => PRIVACY_MANIFEST.test(p)) && !/privacyManifests/.test(all + JSON.stringify(ctx.files.find((f) => /app\.(json|config\.[jt]s)$/.test(f.path))?.content ?? ""))) {
        out.push(issue("APP-02", "No Apple privacy manifest", `Your app uses ${sdkDeps.join(", ")}. Apple requires a privacy manifest declaring what data the app and its SDKs collect, and it must match your App Store privacy labels.`, "Add PrivacyInfo.xcprivacy (or ios.privacyManifests in Expo's app config) listing the data collected and why.", { path: "package.json", evidence: sdkDeps.join(", ") }));
      }
      const extPay = first(files, IOS_EXTERNAL_PAY);
      if (extPay && !IAP.test(all + JSON.stringify(ctx.packageJson ?? {}))) {
        out.push(issue("APP-09", "Digital purchases sent outside the App Store", "Apple and Google generally require their own billing for digital goods and subscriptions in the app, apart from specific exceptions and regions.", "Use in-app purchases (RevenueCat makes this easier), or check you qualify for an exception before linking out.", extPay));
      }
    }
    if (kind.android && profile.accounts && !/(delete (your |my )?account|account deletion|data deletion|request deletion)/i.test(words) && !ctx.allPaths.some((p) => /delete-?account|account-?deletion|data-?deletion/i.test(p))) {
      out.push(issue("APP-05", "No web page for deleting an account", "Google Play requires apps with accounts to offer a public web page where people can ask for their account and data to be deleted, linked from the Data safety form.", "Publish a page (for example /delete-account) explaining how to delete an account and data, with a form or email, and add its link in Play Console.", anyFile));
    }
    if (kind.mobile) {
      const wall = first(files.filter((f) => !/(^|\/)(api|server|actions?)\b|route\.[jt]s$|actions?\.[jt]s$/.test(f.path)), LOGIN_WALL);
      if (wall) {
        out.push(issue("APP-07", "Sign-in forced before anything else", "Apple rejects apps that require an account before using features that don't need one.", "Let people look around first, and ask them to sign in only for features that need an account.", wall));
      }
      if (profile.ai && !AI_PERMISSION.test(all + words)) {
        out.push(issue("APP-14", "Data sent to AI with no in-app permission", "Apple's guidelines require apps to clearly say when personal data goes to a third-party AI and get permission first.", "Before the first AI request, show who the data goes to and ask the user to agree.", first(files, /openai|anthropic|gemini|generateText|chat\.completions/i) ?? anyFile));
      }
      const wrap = ctx.files.find((f) => WEBVIEW_ONLY.test(f.content));
      if (wrap && files.filter((f) => /\.(tsx|jsx)$/.test(f.path)).length < 8) {
        const m = WEBVIEW_ONLY.exec(wrap.content)!;
        out.push(issue("APP-17", "App is mostly a wrapped website", "Apple rejects apps that are just a website in a frame, with no native features.", "Add native value such as offline use, push notifications, widgets or device features, or ship as a web app instead.", { file: wrap, index: m.index, match: m[0] }));
      }
    }
    const scopes = first(files, GOOGLE_SCOPES);
    if (scopes) {
      out.push(issue("APP-24", "Sensitive Google permissions requested", "Gmail, Drive, Calendar and Contacts scopes need Google's OAuth verification, and restricted scopes need a yearly security assessment and a privacy policy that meets Google's Limited Use rules.", "Ask only for the narrowest scopes you need, complete Google's verification, and add the Limited Use statement to your privacy policy.", scopes));
    }

    // Licences
    const stock = first(files, STOCK_HOTLINK);
    if (stock) {
      out.push(issue("IPL-01", "Images loaded from stock photo sites", "Images linked straight from Getty, Shutterstock or similar usually aren't licensed for use, and those agencies chase unlicensed use.", "Buy a licence and host the image yourself, or use free-licence images (Unsplash, Pexels) or your own.", stock));
    }
    const logos = first(ui, LOGO_WALL);
    if (logos) {
      out.push(issue("IPL-07", "Other companies' logos shown as customers or press", "Showing well-known logos as customers, partners or press without permission can be trade mark infringement and misleading advertising.", "Only show logos of real customers or coverage, with their permission, and keep the evidence.", logos));
    }
    const gpl = files.find((f) => GPL_HEADER.test(f.content));
    if (gpl) {
      const m = GPL_HEADER.exec(gpl.content)!;
      out.push(issue("IPL-09", "Code under a copyleft licence in your app", "A file carries a GPL licence header. Using GPL code can require you to release your own source code under the same licence.", "Replace the file with your own code or a permissively licensed library, or check the licence terms carefully.", { file: gpl, index: m.index, match: m[0] }));
    }

    // Sector claims
    const cure = first(ui, CURE_CLAIM);
    if (cure) {
      out.push(issue("SCT-05", "Health claim that the product treats a condition", "Saying a product treats, cures or prevents a condition makes it a medical claim. That can need medical device approval and breaks advertising rules otherwise.", "Remove treatment claims, or describe general wellbeing benefits you can support with evidence.", cure));
    }
    const fin = first(ui, FIN_PROMO);
    if (fin && profile.sectors.some((s) => ["finance", "crypto", "credit"].includes(s)) && !RISK_WARNING.test(words)) {
      out.push(issue("SCT-07", "Investment or crypto promotion with no risk warning", "UK financial promotions must be approved by an authorised firm and carry clear risk warnings. Crypto promotions have their own strict rules.", "Add the required risk warning, and have promotions approved by an FCA-authorised firm (or remove them).", fin));
    }
    if (profile.sectors.includes("recording") && RECORDING.test(all) && !RECORDING_NOTICE.test(all)) {
      out.push(issue("SCT-19", "Calls or meetings recorded with no notice", "Several US states need every participant's consent to record, and UK and EU law need people told. Meeting bots that join silently cause most complaints.", "Announce recording to every participant at the start, and let them object or leave.", first(files, RECORDING)));
    }
    return out;
  },
};
