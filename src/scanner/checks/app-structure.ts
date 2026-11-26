import { isCodeFile, stripNonCode } from "../files";
import type { Check, Finding } from "../types";
import { detectVendors, privacyPolicyText } from "./detect";
import { appKind } from "./helpers";

const SIGNUP = /\b(signUp|signInWithOtp|signInWithPassword|createUserWithEmailAndPassword|auth\.signup|registerUser|clerk|next-auth|@auth\/|supabase\.auth)\b/;
const DELETE_ACCOUNT = /(delete[\s_-]?(my[\s_-]?)?account|deleteUser|auth\.admin\.deleteUser|close[\s_-]?account|remove[\s_-]?account|deleteAccount)/i;

// Any mention of the page in code: a route ("/privacy"), a router link
// (<Link to="/privacy-policy">), an outside URL ("https://example.com/legal/privacy")
// or link text (>Privacy Policy<). Builders like Lovable use router links, not hrefs.
const PRIVACY_REF = /["'`][^"'`\n]*privacy[^"'`\n]*["'`]|>\s*privacy(\s+(policy|notice))?\s*</i;
const TERMS_REF =
  /["'`][^"'`\n]*(terms|\btos\b|conditions)[^"'`\n]*["'`]|>\s*(terms|terms of (service|use)|terms (and|&amp;|&) conditions)\s*</i;

function hasRoute(paths: string[], word: RegExp): boolean {
  return paths.some((p) => word.test(p));
}

export const appStructureCheck: Check = {
  name: "app-structure",
  ids: ["PRV-01", "LGL-06", "PRV-11", "AIX-01", "APP-01", "APP-04"],
  run(ctx) {
    const findings: Finding[] = [];
    const paths = ctx.files.map((f) => f.path.toLowerCase());
    const code = ctx.files.filter((f) => isCodeFile(f.path));
    const allCode = code.map((f) => stripNonCode(f.content)).join("\n");

    const looksLikeApp = code.length > 0;
    if (!looksLikeApp) return findings;
    // Phone apps get the app store version of these checks, which also covers the store listing.
    const mobile = appKind(ctx).mobile;

    const hasPrivacy =
      hasRoute(paths, /privacy/) || PRIVACY_REF.test(allCode);
    if (!hasPrivacy) {
      findings.push({
        checkId: mobile ? "APP-01" : "PRV-01",
        severity: "high",
        title: "No link to a privacy policy found",
        detail: "We could not find a privacy policy page, or a link to one, anywhere in the code. If yours lives on another site, link to it from the app's footer and sign-up form so users can find it. Any app that collects personal data, even just an email address or analytics, must have one that is easy to find.",
        fix: "Add a /privacy page that explains what you collect, why, who you share it with, how long you keep it and how people can use their rights. Link it from the footer and the sign-up form.",
      });
    }

    const hasTerms =
      hasRoute(paths, /(terms|tos|conditions)/) || TERMS_REF.test(allCode);
    if (!hasTerms) {
      findings.push({
        checkId: "LGL-06",
        severity: "med",
        title: "No link to terms of service found",
        detail: "We could not find a terms of service page, or a link to one, anywhere in the code. If yours lives on another site, link to it from the app. Without terms you have no agreed rules for using the app, refunds or limits on your liability.",
        fix: "Add a /terms page and link it from the footer and at sign-up or checkout.",
      });
    }

    if (SIGNUP.test(allCode) && !DELETE_ACCOUNT.test(allCode)) {
      findings.push({
        checkId: mobile ? "APP-04" : "PRV-11",
        severity: "high",
        title: "Users can sign up but cannot delete their account",
        detail: "The app has sign-up, but we found no way for users to delete their account. People have a right to have their data erased, and Apple and Google require in-app account deletion.",
        fix: "Add a Delete account option in settings that removes the user and their data, or clearly explains how to request it.",
      });
    }

    const { vendors } = detectVendors(ctx);
    const ai = vendors.filter((v) => v.kind === "ai");
    const policy = privacyPolicyText(ctx);
    if (ai.length > 0 && !policy) {
      // Only raise this when the tracking check cannot (it needs a policy to compare).
      findings.push({
        checkId: "AIX-01",
        severity: "med",
        title: "AI features found: check what you tell users",
        detail: `The app uses ${ai.map((v) => v.name).join(", ")}. Users should be told when they are dealing with AI and what data is sent to the provider.`,
        fix: "Label AI-generated content and AI chat clearly, and explain in your privacy policy what is sent to the AI provider.",
      });
    }

    return findings;
  },
};
