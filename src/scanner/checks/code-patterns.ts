import { isCodeFile, lineOf, stripNonCode } from "../files";
import type { Check, Finding } from "../types";

export const codePatternsCheck: Check = {
  name: "code-patterns",
  ids: ["SEC-18", "SEC-06", "SEC-11", "MKT-03", "ACC-01", "ACC-10"],
  run(ctx) {
    const findings: Finding[] = [];
    const code = ctx.files
      .filter((f) => isCodeFile(f.path))
      .map((f) => ({ path: f.path, content: stripNonCode(f.content) }));

    // SEC-18: Stripe webhook without signature check
    for (const f of code) {
      const isWebhook = /webhook/i.test(f.path) || /stripe-signature/i.test(f.content);
      if (!isWebhook || !/stripe/i.test(f.content)) continue;
      if (/constructEvent(Async)?\s*\(/.test(f.content)) continue;
      findings.push({
        checkId: "SEC-18",
        severity: "high",
        title: "Stripe webhook does not check the signature",
        detail: `${f.path} handles Stripe events but never verifies they came from Stripe. Anyone could send a fake "payment succeeded" event and unlock paid features.`,
        fix: "Verify each event with stripe.webhooks.constructEvent(rawBody, signature, webhookSecret) before acting on it.",
        file: f.path,
      });
    }

    // SEC-06: weak password hashing
    const WEAK_HASH = /(createHash\s*\(\s*['"](md5|sha1)['"]|\bmd5\s*\(|\bsha1\s*\()/gi;
    for (const f of code) {
      if (!/password/i.test(f.content)) continue;
      const m = WEAK_HASH.exec(f.content);
      WEAK_HASH.lastIndex = 0;
      if (!m) continue;
      findings.push({
        checkId: "SEC-06",
        severity: "high",
        title: "Passwords stored with a weak hash",
        detail: `${f.path} works with passwords and uses ${m[2] ?? m[0].replace(/\W/g, "")}, which can be cracked quickly if the database leaks.`,
        fix: "Use your auth provider's built-in sign-in, or hash with bcrypt, scrypt or argon2.",
        file: f.path,
        line: lineOf(f.content, m.index),
        evidence: m[0],
      });
    }

    // SEC-11: raw HTML without sanitising
    const RAW_HTML = /dangerouslySetInnerHTML|\.innerHTML\s*=|v-html\s*=/g;
    for (const f of code) {
      if (/dompurify|sanitize-html|isomorphic-dompurify|xss\b/i.test(f.content)) continue;
      let m: RegExpExecArray | null = null;
      for (const hit of f.content.matchAll(RAW_HTML)) {
        // Inline <script> tags (theme or analytics snippets) are written by the developer, not users.
        const before = f.content.slice(Math.max(0, (hit.index ?? 0) - 200), hit.index ?? 0);
        if (/<script\b[^>]*$/.test(before)) continue;
        m = hit as RegExpExecArray;
        break;
      }
      if (!m) continue;
      findings.push({
        checkId: "SEC-11",
        severity: "med",
        title: "Raw HTML inserted without cleaning",
        detail: `${f.path} inserts HTML directly into the page. If any of it comes from users, an attacker can run scripts in other people's browsers.`,
        fix: "Avoid inserting raw HTML. If you must, clean it first with DOMPurify.",
        file: f.path,
        line: lineOf(f.content, m.index),
        evidence: m[0],
      });
    }

    // PRV-05 / MKT-03: pre-ticked marketing consent
    const PRETICK = /<input[^>]*type=["']checkbox["'][^>]*(defaultChecked|checked)(?:=\{?\s*true\s*\}?)?(?![^>]*=\{?\s*false)[^>]*>/gi;
    for (const f of code) {
      for (const m of f.content.matchAll(PRETICK)) {
        const around = f.content.slice(Math.max(0, (m.index ?? 0) - 300), (m.index ?? 0) + 300);
        if (!/(marketing|newsletter|offers|promotion|updates|emails?)/i.test(around)) continue;
        findings.push({
          checkId: "MKT-03",
          severity: "high",
          title: "Marketing consent box is ticked by default",
          detail: `${f.path} has a marketing or newsletter checkbox that starts ticked. Consent to marketing must be an active choice, so a pre-ticked box is not valid consent.`,
          fix: "Leave the box unticked by default and only send marketing to people who tick it.",
          file: f.path,
          line: lineOf(f.content, m.index ?? 0),
          evidence: m[0].slice(0, 120),
        });
      }
    }

    // ACC-01: images without alt text
    const IMG = /<img\b(?![^>]*\balt\s*=)[^>]*>/gi;
    let missingAlt = 0;
    let first: { file: string; line: number } | undefined;
    for (const f of code) {
      for (const m of f.content.matchAll(IMG)) {
        missingAlt++;
        first ??= { file: f.path, line: lineOf(f.content, m.index ?? 0) };
      }
    }
    if (missingAlt > 0 && first) {
      findings.push({
        checkId: "ACC-01",
        severity: "med",
        title: `${missingAlt} image${missingAlt === 1 ? "" : "s"} without alt text`,
        detail: "Screen readers cannot describe images that have no alt text, which fails accessibility standards (WCAG 1.1.1).",
        fix: 'Add an alt attribute describing each image, or alt="" for purely decorative ones.',
        file: first.file,
        line: first.line,
      });
    }

    // ACC-10: page language
    const htmlTags = code.flatMap((f) =>
      [...f.content.matchAll(/^\s*<html\b[^>]*>/gim)].map((m) => ({ f, m })),
    );
    const noLang = htmlTags.find(({ m }) => !/\blang\s*=/.test(m[0]));
    if (noLang) {
      findings.push({
        checkId: "ACC-10",
        severity: "low",
        title: "Page language not set",
        detail: `The <html> tag in ${noLang.f.path} has no lang attribute, so screen readers may read the page in the wrong accent or language.`,
        fix: 'Add lang="en" (or your language) to the <html> tag.',
        file: noLang.f.path,
        line: lineOf(noLang.f.content, noLang.m.index ?? 0),
      });
    }

    return findings;
  },
};
