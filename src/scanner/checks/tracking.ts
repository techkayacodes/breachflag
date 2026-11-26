import type { Check, Finding } from "../types";
import { detectVendors, privacyPolicyText } from "./detect";

export const trackingCheck: Check = {
  name: "tracking",
  ids: ["CKS-02", "CKS-14", "CKS-15", "PRV-03", "PRV-22"],
  run(ctx) {
    const findings: Finding[] = [];
    const { vendors, hasConsentTool } = detectVendors(ctx);
    const trackers = vendors.filter((v) =>
      ["analytics", "advertising", "session-replay"].includes(v.kind),
    );
    const names = (list: typeof vendors) => list.map((v) => v.name).join(", ");

    if (trackers.length > 0 && !hasConsentTool) {
      findings.push({
        checkId: "CKS-02",
        severity: "high",
        title: "Tracking tools with no cookie consent",
        detail: `The code loads ${names(trackers)}, but we found no cookie consent banner or consent tool. In the UK and EU these tools need the visitor's agreement before they run.`,
        fix: "Add a consent banner with equally clear Accept and Reject buttons, and only load these tools after the visitor accepts. Our live site check confirms what actually fires.",
      });
    }

    const replay = trackers.filter((v) => v.kind === "session-replay");
    if (replay.length > 0) {
      findings.push({
        checkId: "CKS-15",
        severity: "high",
        title: "Session recording tool in use",
        detail: `${names(replay)} records what visitors do on the page. Without consent, and without masking of typed text, this can capture personal data and passwords. In the US it has led to wiretapping claims.`,
        fix: "Only start recording after consent, mask all input fields in the tool's settings, and name the tool in your privacy policy.",
      });
    }

    const usesGoogle = trackers.some((v) => v.name.startsWith("Google"));
    const hasConsentMode = ctx.files.some((f) =>
      /gtag\s*\(\s*['"]consent['"]\s*,\s*['"](default|update)['"]/.test(f.content),
    );
    if (usesGoogle && !hasConsentMode) {
      findings.push({
        checkId: "CKS-14",
        severity: "med",
        title: "Google Consent Mode not set up",
        detail: "Google Analytics or Tag Manager is in use, but the code never sends Google the visitor's consent choice. Google requires this for UK and EU visitors when its ads or measurement features are used.",
        fix: "Set gtag('consent', 'default', {...}) to denied before the tags load, and send an update when the visitor accepts in your banner.",
      });
    }

    const policy = privacyPolicyText(ctx);
    if (policy) {
      const unnamed = vendors.filter(
        (v) => v.kind !== "payments" && !v.policyNames.some((n) => policy.includes(n)),
      );
      const ai = unnamed.filter((v) => v.kind === "ai");
      const others = unnamed.filter((v) => v.kind !== "ai");
      if (others.length > 0) {
        findings.push({
          checkId: "PRV-03",
          severity: "high",
          title: "Privacy policy does not name all your tracking tools",
          detail: `The app uses ${names(others)}, but your privacy policy page does not mention them. A policy that does not match what the app does is misleading.`,
          fix: "List each tool in your privacy policy: what it collects, why, and the company behind it.",
        });
      }
      if (ai.length > 0) {
        findings.push({
          checkId: "PRV-22",
          severity: "high",
          title: "Privacy policy does not mention your AI provider",
          detail: `User data appears to be sent to ${names(ai)}, but your privacy policy page does not name it.`,
          fix: "Say in your privacy policy what you send to the AI provider, why, and whether it is used for training. Turn off training on your data in the provider's settings where you can.",
        });
      }
    }

    return findings;
  },
};
