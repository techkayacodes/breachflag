import type { Check, Finding } from "../types";
import { anyIn, appKind, at, code, findIn, hasDep } from "./helpers";

// App store rules. Only run when the repository builds a phone app or a
// browser extension. (APP-01 and APP-04 are reported by app-structure.)

const DANGEROUS_ANDROID = /android\.permission\.(READ_CONTACTS|READ_SMS|RECEIVE_SMS|READ_CALL_LOG|RECORD_AUDIO|ACCESS_FINE_LOCATION|READ_EXTERNAL_STORAGE|READ_MEDIA_IMAGES|CAMERA|BODY_SENSORS|READ_PHONE_STATE)/g;

export const appStoreCheck: Check = {
  name: "app-store",
  ids: ["APP-06", "APP-08", "APP-10", "APP-11", "APP-13", "APP-22", "APP-26"],
  run(ctx) {
    const findings: Finding[] = [];
    const kind = appKind(ctx);
    if (!kind.mobile && !kind.extension) return findings;
    const files = code(ctx);
    const config = ctx.files.filter((f) =>
      /(^|\/)(app\.json|app\.config\.[jt]s|Info\.plist|AndroidManifest\.xml|capacitor\.config\.(json|ts))$/.test(f.path),
    );
    const configText = config.map((f) => f.content).join("\n");

    if (kind.ios) {
      // APP-06: Apple privacy manifest.
      const hasManifest =
        ctx.allPaths.some((p) => p.endsWith("PrivacyInfo.xcprivacy")) || /privacyManifests/.test(configText);
      if (!hasManifest) {
        findings.push({
          checkId: "APP-06",
          severity: "high",
          title: "No Apple privacy manifest",
          detail:
            "Apple requires a privacy manifest (PrivacyInfo.xcprivacy) declaring the data your app collects and why it uses certain system features. Apps without one are rejected at review.",
          fix: "Add a PrivacyInfo.xcprivacy file to the iOS project, or the privacyManifests setting under ios in Expo's app.json, listing your data types and required-reason APIs.",
        });
      }

      // APP-08: Google or Facebook sign-in with no Sign in with Apple.
      const social = findIn(
        files,
        /(provider:\s*["'](google|facebook)["']|GoogleSignin|@react-native-google-signin|expo-auth-session\/providers\/(google|facebook)|react-native-fbsdk)/,
      );
      const apple = anyIn(files, /provider:\s*["']apple["']|expo-apple-authentication|appleAuth|AppleAuthentication/) ||
        hasDep(ctx, "expo-apple-authentication", "@invertase/react-native-apple-authentication");
      if (social && !apple) {
        findings.push(
          at(
            {
              checkId: "APP-08",
              severity: "med",
              title: "Social sign-in without Sign in with Apple",
              detail:
                "The iPhone app offers Google or Facebook sign-in. Apple requires an equally private option, in practice Sign in with Apple, alongside them.",
              fix: "Add Sign in with Apple (expo-apple-authentication, or your auth provider's Apple option) next to the other sign-in buttons.",
            },
            social,
          ),
        );
      }
    }

    // APP-10: subscription screen missing what the stores require.
    if (hasDep(ctx, "react-native-purchases", "react-native-iap", "expo-in-app-purchases", "@revenuecat/purchases-capacitor", "cordova-plugin-purchase")) {
      const restore = anyIn(files, /restore\s*purchases?|restorePurchases|restoreTransactions/i);
      const legal = anyIn(files, /terms/i) && anyIn(files, /privacy/i);
      if (!restore || !legal) {
        findings.push({
          checkId: "APP-10",
          severity: "high",
          title: !restore ? "No Restore purchases option" : "Subscription screen missing terms or privacy links",
          detail:
            "Apple and Google require subscription screens to show the price and billing period, say it renews automatically, offer Restore purchases, and link your terms and privacy policy. Missing any of these is a common rejection.",
          fix: "Add a Restore purchases button, the renewal wording, and links to your terms and privacy policy on the subscription screen.",
        });
      }
    }

    // APP-11: permission prompts with vague reasons, or broad permissions.
    const vague = findIn(
      config,
      /(NS\w+UsageDescription)["']?\s*[:>]\s*(<string>)?["']?\s*(this app (needs|requires|uses) [^"'<]{0,25}|needed|required|permission (required|needed)|allow access)["'<]/i,
    );
    const broad = [...new Set([...configText.matchAll(DANGEROUS_ANDROID)].map((m) => m[1]))];
    if (vague || broad.length >= 3) {
      findings.push(
        at(
          {
            checkId: "APP-11",
            severity: "med",
            title: vague ? "Permission request doesn't explain why" : `App asks for ${broad.length} sensitive permissions`,
            detail: vague
              ? "A permission prompt gives a generic reason. Apple rejects prompts that don't say specifically what the feature does with the access."
              : `The app requests ${broad.join(", ")}. Stores check that each permission is needed by a feature the user can see.`,
            fix: 'Write each permission reason as what the feature does, for example "Used to scan receipts with your camera", and remove permissions no feature needs.',
          },
          vague,
        ),
      );
    }

    // APP-13: AI features with no way to report output.
    const ai = anyIn(files, /\b(openai|anthropic|generateText|streamText|@google\/genai|@ai-sdk\/)/);
    if (kind.mobile && ai && !anyIn(files, /\breport\b|flag(Response|Message|Output)/i)) {
      findings.push({
        checkId: "APP-13",
        severity: "med",
        title: "No way to report AI responses in the app",
        detail:
          "Google Play requires apps that generate content with AI to let users report offensive or harmful output from inside the app.",
        fix: "Add a Report button to each AI response that saves the response and the user's reason for you to review.",
      });
    }

    // APP-22: background location.
    const bgLocation = findIn(
      [...config, ...files],
      /ACCESS_BACKGROUND_LOCATION|startLocationUpdatesAsync|isAndroidBackgroundLocationEnabled|UIBackgroundModes[\s\S]{0,200}location/,
    );
    if (bgLocation) {
      findings.push(
        at(
          {
            checkId: "APP-22",
            severity: "med",
            title: "App uses location in the background",
            detail:
              "Background location needs a declaration form and a video in Google Play, and a clear reason for Apple. Apps that skip this are removed.",
            fix: "Only use background location if a core feature needs it. If it does, complete the Play Console location declaration and explain the feature in the permission prompt.",
          },
          bgLocation,
        ),
      );
    }

    // APP-26: browser extension asking for more than it needs.
    if (kind.extension) {
      const manifest = ctx.files.find((f) => /(^|\/)manifest\.json$/.test(f.path) && /"manifest_version"/.test(f.content));
      if (manifest) {
        const allUrls = /<all_urls>|"\*:\/\/\*\/\*"|"https?:\/\/\*\/\*"/.test(manifest.content);
        const heavy = ["history", "cookies", "webRequest", "tabs", "management", "debugger"].filter((p) =>
          new RegExp(`"${p}"`).test(manifest.content),
        );
        if (allUrls || heavy.length >= 3) {
          findings.push({
            checkId: "APP-26",
            severity: "low",
            title: "Extension asks for broad permissions",
            detail: `The extension requests ${allUrls ? "access to every website" : ""}${allUrls && heavy.length ? " and " : ""}${heavy.join(", ")}. The Chrome Web Store rejects or delays extensions that ask for more than their single purpose needs.`,
            fix: "Limit host permissions to the sites the extension works on, use activeTab where you can, and drop permissions no feature uses.",
            file: manifest.path,
          });
        }
      }
    }

    return findings;
  },
};
