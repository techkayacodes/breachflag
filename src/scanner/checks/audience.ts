import { lineOf } from "../files";
import type { Check, Finding } from "../types";
import { anyIn, appKind, CHILD_SIGNALS, code, HEALTH_SIGNALS } from "./helpers";
import { detectVendors } from "./detect";

// Accessibility, who the app is for (children, health), user content and licences.

const COMMERCIAL_FONTS =
  /(helvetica|gotham|proxima[-_ ]?nova|avenir|futura|gill[-_ ]?sans|\bdin\b|circular|graphik|neue[-_ ]?haas|brandon|sofia[-_ ]?pro|museo|akzidenz|frutiger|univers|freight|canela|sohne|söhne|gt[-_ ](america|walsheim|sectra|eesti))/i;

export const audienceCheck: Check = {
  name: "audience",
  ids: ["ACC-02", "ACC-03", "KID-02", "APP-16", "UGC-03", "UGC-07", "SCT-02", "IPL-02", "IPL-03", "IPL-04", "IPL-05"],
  run(ctx) {
    const findings: Finding[] = [];
    const files = code(ctx);
    const markup = files.filter((f) => /\.(tsx|jsx|vue|svelte|astro|html?)$/.test(f.path));
    const { vendors } = detectVendors(ctx);
    const trackers = vendors.filter((v) => ["analytics", "advertising", "session-replay"].includes(v.kind));
    const kind = appKind(ctx);

    // ACC-02: form fields with no label.
    const labelled = new Set<string>();
    for (const f of markup) {
      for (const m of f.content.matchAll(/(htmlFor|for)=["'{]\s*["'`]?([\w-]+)/g)) labelled.add(m[2]);
      // Built ids such as htmlFor={`reason-${i.id}`}: match the whole expression.
      for (const m of f.content.matchAll(/htmlFor=\{(`[^`]*`|[\w.]+)\}/g)) labelled.add(m[1]);
    }
    let unlabelled = 0;
    let firstField: { file: string; line: number } | undefined;
    for (const f of markup) {
      for (const m of f.content.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
        const attrs = m[2];
        if (/type=["'](hidden|submit|button|reset|image)["']/i.test(attrs)) continue;
        if (/aria-label(ledby)?=|title=/.test(attrs)) continue;
        // Hidden helper inputs (opened by another button) aren't reached directly.
        if (/tabIndex=\{?\s*["']?-1|aria-hidden|\bhidden\b|sr-only|opacity-0|display:\s*["']?none/.test(attrs)) continue;
        const id = /\bid=["']([\w-]+)["']/.exec(attrs)?.[1] ?? /\bid=\{(`[^`]*`|[\w.]+)\}/.exec(attrs)?.[1];
        if (id && labelled.has(id)) continue;
        const before = f.content.slice(Math.max(0, (m.index ?? 0) - 400), m.index ?? 0);
        if (before.lastIndexOf("<label") > before.lastIndexOf("</label>")) continue;
        if (/\{\.\.\.\w+\}/.test(attrs)) continue; // props spread in: can't tell
        unlabelled++;
        firstField ??= { file: f.path, line: lineOf(f.content, m.index ?? 0) };
      }
    }
    if (unlabelled > 0 && firstField) {
      findings.push({
        checkId: "ACC-02",
        severity: "high",
        title: `${unlabelled} form field${unlabelled === 1 ? "" : "s"} without a label`,
        detail:
          "Screen readers can't tell people what to type into fields with no label. Placeholder text doesn't count, because it disappears and often isn't read out.",
        fix: 'Give each field a <label htmlFor="id"> linked to its id, or an aria-label if a visible label really doesn\'t fit.',
        file: firstField.file,
        line: firstField.line,
      });
    }

    // ACC-03: icon-only buttons with no name, and vague link text.
    let nameless = 0;
    let firstButton: { file: string; line: number } | undefined;
    for (const f of markup) {
      for (const m of f.content.matchAll(/<button\b([^>]*)>\s*(<svg[\s\S]*?<\/svg>|<[A-Z]\w*(Icon)?\b[^>]*\/>)\s*<\/button>/g)) {
        if (/aria-label(ledby)?=|title=/.test(m[1])) continue;
        nameless++;
        firstButton ??= { file: f.path, line: lineOf(f.content, m.index ?? 0) };
      }
    }
    const vague = markup
      .flatMap((f) => [...f.content.matchAll(/<(a|Link)\b[^>]*>\s*(click here|here|read more|more|link)\s*<\/(a|Link)>/gi)].map((m) => ({ f, m })))
      .at(0);
    if (nameless > 0 || vague) {
      findings.push({
        checkId: "ACC-03",
        severity: "high",
        title: nameless > 0 ? `${nameless} icon button${nameless === 1 ? "" : "s"} with no name` : `Link text "${vague!.m[2]}" doesn't say where it goes`,
        detail:
          "Screen readers announce buttons and links by their text. An icon-only button is read as just \"button\", and links like \"click here\" make no sense out of context.",
        fix: 'Add aria-label to icon buttons (for example aria-label="Close"), and write link text that describes the destination.',
        file: firstButton?.file ?? vague?.f.path,
        line: firstButton?.line ?? (vague ? lineOf(vague.f.content, vague.m.index ?? 0) : undefined),
      });
    }

    // KID-02 and APP-16: apps aimed at children that run trackers or ads.
    const aboutText = ctx.files
      .filter((f) => /(^|\/)(readme\.md|package\.json|app\.json|index\.html)$/i.test(f.path) || /\.(tsx|jsx|html)$/.test(f.path))
      .map((f) => f.content)
      .join("\n");
    if (CHILD_SIGNALS.test(aboutText) && trackers.length > 0) {
      findings.push({
        checkId: kind.mobile ? "APP-16" : "KID-02",
        severity: "high",
        title: "App for children runs tracking or ads",
        detail: `Your app looks like it's aimed at children, and it runs ${trackers.map((v) => v.name).join(", ")}. Children's privacy rules ban behavioural ads and most tracking without verified parental consent, and the app stores reject children's apps with third-party analytics or ads.`,
        fix: "Remove advertising and tracking tools from the children's parts of the app, or switch to contextual ads and analytics configured for children. If the app isn't for children, you can ignore this.",
      });
    }

    // UGC-03 and UGC-07: user posts with no way to report or block.
    const ugc = anyIn(
      files,
      /\.from\(\s*["'`](posts?|comments?|reviews?|threads?|replies|direct_messages)["'`]\s*\)\s*\.insert|collection\(\s*\w+,\s*["'`](posts|comments|reviews)["'`]\s*\)/i,
    ) || ctx.files.some((f) => f.path.endsWith(".sql") && /create\s+table\s+(if\s+not\s+exists\s+)?(public\.)?"?(posts|comments|reviews|threads|direct_messages)"?/i.test(f.content));
    if (ugc) {
      const canReport = anyIn(files, /\b(report(Post|Comment|User|Content|Message)?|flag(Post|Comment|Content)|reports?["'`]\s*\)|moderat)/i);
      const canBlock = anyIn(files, /\b(block(User|ed_?users?|ed)?|mute(User|d)?)\b/i);
      if (!canReport) {
        findings.push({
          checkId: "UGC-03",
          severity: "high",
          title: "No way to report posts or messages",
          detail:
            "People can post content in your app, but we found no way to report it. The UK Online Safety Act and EU Digital Services Act require a simple reporting tool and a complaints process, and the app stores require it too.",
          fix: "Add a Report option to every post, comment and message, save reports for review, and reply to the person who reported.",
        });
      }
      if (!canBlock) {
        findings.push({
          checkId: "UGC-07",
          severity: "high",
          title: "No way to block or mute other users",
          detail:
            "Apple and Google require apps with user content to let people block abusive users, and Ofcom's codes expect it.",
          fix: "Add Block and Mute options to user profiles and messages, and hide blocked users' content from the person who blocked them.",
        });
      }
    }

    // SCT-02: health data shared with ad or analytics platforms.
    if (HEALTH_SIGNALS.test(aboutText) && trackers.length > 0) {
      findings.push({
        checkId: "SCT-02",
        severity: "high",
        title: "Health app shares data with tracking tools",
        detail: `Your app appears to handle health information and runs ${trackers.map((v) => v.name).join(", ")}. Sending health-related events to ad or analytics platforms has led to large fines in the US, and health data needs explicit consent under UK and EU law.`,
        fix: "Don't send health-related events, page names or answers to ad or analytics tools. Use analytics that stay on your own servers for those screens.",
      });
    }

    // IPL-02: commercial fonts bundled with the app.
    const fonts = ctx.allPaths.filter((p) => /\.(woff2?|otf|ttf)$/i.test(p) && COMMERCIAL_FONTS.test(p.split("/").pop() ?? ""));
    if (fonts.length > 0) {
      findings.push({
        checkId: "IPL-02",
        severity: "med",
        title: "Commercial font files bundled with the app",
        detail: `${fonts.slice(0, 3).join(", ")}${fonts.length > 3 ? " and others" : ""} look like commercial fonts. Desktop font licences usually don't cover websites or apps, which need a separate web or app licence.`,
        fix: "Check you hold a web or app licence for each font, or switch to an open-licence font such as Inter, Geist or one from Google Fonts.",
        file: fonts[0],
      });
    }

    // IPL-03, IPL-05, IPL-04: licences of shipped packages.
    const prod = ctx.lockPackages.filter((p) => !p.dev);
    const withLicence = prod.filter((p) => p.license);
    if (prod.length > 0 && withLicence.length / prod.length > 0.5) {
      const copyleft = withLicence.filter((p) => /(^|[^L])(A?GPL)/i.test(p.license!) && !/LGPL/i.test(p.license!));
      if (copyleft.length > 0) {
        findings.push({
          checkId: "IPL-03",
          severity: "high",
          title: `${copyleft.length} package${copyleft.length === 1 ? "" : "s"} under GPL or AGPL`,
          detail: `${copyleft
            .slice(0, 5)
            .map((p) => `${p.name} (${p.license})`)
            .join(", ")}. Copyleft licences can require you to publish your own source code. AGPL applies even when the software only runs on your server.`,
          fix: "Replace these packages with permissively licensed ones (MIT, Apache 2.0, BSD), or check with a lawyer whether your use triggers the licence.",
        });
      }
      const risky = prod.filter(
        (p) => !p.license || /UNLICENSED|SEE LICENSE IN|NC\b|NonCommercial|BUSL|Commons Clause|SSPL|Elastic/i.test(p.license),
      );
      if (risky.length > 0 && risky.length <= prod.length * 0.2) {
        findings.push({
          checkId: "IPL-05",
          severity: "med",
          title: `${risky.length} package${risky.length === 1 ? "" : "s"} with no licence or a restrictive one`,
          detail: `${risky
            .slice(0, 5)
            .map((p) => `${p.name} (${p.license ?? "no licence"})`)
            .join(", ")}. Code with no licence can't legally be reused, and licences like BUSL or non-commercial ones can rule out paid use.`,
          fix: "Check each package's licence page. Replace any you can't use commercially, or get permission from the author.",
        });
      }
      const distributed = kind.mobile || kind.extension;
      const hasNotices = ctx.allPaths.some((p) => /(third[-_ ]?party|notices?|licen[cs]es?|oss)[^/]*\.(txt|md|json|html)$/i.test(p));
      if (distributed && !hasNotices) {
        findings.push({
          checkId: "IPL-04",
          severity: "low",
          title: "No open-source notices file",
          detail:
            "Your app is distributed to people's devices and includes open-source packages. MIT, BSD and Apache licences require you to include their copyright notices.",
          fix: "Generate a notices file (for example with license-checker or the react-native-oss-licenses tool) and show it on an Open-source licences screen.",
        });
      }
    }

    return findings;
  },
};
