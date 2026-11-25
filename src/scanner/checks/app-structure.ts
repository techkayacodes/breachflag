import { isCodeFile, stripNonCode } from "../files";
import type { Check, Finding } from "../types";
import { detectVendors, privacyPolicyText } from "./detect";

const SIGNUP = /\b(signUp|signInWithOtp|signInWithPassword|createUserWithEmailAndPassword|auth\.signup|registerUser|clerk|next-auth|@auth\/|supabase\.auth)\b/;
const DELETE_ACCOUNT = /(delete[\s_-]?(my[\s_-]?)?account|deleteUser|auth\.admin\.deleteUser|close[\s_-]?account|remove[\s_-]?account|deleteAccount)/i;

function hasRoute(paths: string[], word: RegExp): boolean {
  return paths.some((p) => word.test(p));
}

export const appStructureCheck: Check = {
  name: "app-structure",
  run(ctx) {
    const findings: Finding[] = [];
    const paths = ctx.files.map((f) => f.path.toLowerCase());
    const code = ctx.files.filter((f) => isCodeFile(f.path));
    const allCode = code.map((f) => stripNonCode(f.content)).join("\n");

    const looksLikeApp = code.length > 0;
    if (!looksLikeApp) return findings;

    const hasPrivacy =
      hasRoute(paths, /privacy/) || /href=["'{`][^"'`]*privacy/i.test(allCode);
    if (!hasPrivacy) {
      findings.push({
        checkId: "PRV-01",
        severity: "high",
        title: "No privacy policy found",
        detail: "We could not find a privacy policy page or link. Any app that collects personal data, even just an email address or analytics, must have one that is easy to find.",
        fix: "Add a /privacy page that explains what you collect, why, who you share it with, how long you keep it and how people can use their rights. Link it from the footer and the sign-up form.",
      });
    }

    const hasTerms =
      hasRoute(paths, /(terms|tos|conditions)/) || /href=["'{`][^"'`]*terms/i.test(allCode);
    if (!hasTerms) {
      findings.push({
        checkId: "LGL-06",
        severity: "med",
        title: "No terms of service found",
        detail: "We could not find terms of service. Without them you have no agreed rules for using the app, refunds or limits on your liability.",
        fix: "Add a /terms page and link it from the footer and at sign-up or checkout.",
      });
    }

    if (SIGNUP.test(allCode) && !DELETE_ACCOUNT.test(allCode)) {
      findings.push({
        checkId: "PRV-11",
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
