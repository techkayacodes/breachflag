import { inflateSync } from "node:zlib";
import type { Check, Finding } from "../types";
import { appKind, code } from "./helpers";
import { first, issue, siteText, uiFiles } from "./kit";

// Accessibility problems visible in the code: keyboard access, focus styles,
// form errors, captions, dialogs, autoplay, timeouts, CAPTCHAs, PDFs and
// phone app labels.

const CLICK_DIV = /<(div|span|li|td|img)\b(?=[^>]*\bonClick=)(?![^>]*\b(role=|onKeyDown|onKeyUp|onKeyPress|tabIndex))[^>]*>/;
const OUTLINE_NONE = /\b(outline-none|focus:outline-none|outline:\s*(none|0))\b/;
const FOCUS_STYLE = /focus-visible:|focus:ring|focus:outline-|:focus-visible|:focus\s*\{|focus:border|focus:shadow/;
// A red or green dot or block with no text inside and no accessible name, such
// as <span className="h-2 w-2 rounded-full bg-green-500" />. Coloured text is
// fine: the words carry the meaning.
const COLOUR_ONLY = /<(span|div|i)\b(?![^>]*(aria-label|aria-hidden|title=|sr-only|role=))[^>]*\bbg-(red|green|emerald|rose)-\d{3}\b(?![^>]*(aria-label|aria-hidden|title=|sr-only|role=))[^>]*(\/>|>\s*<\/\1>)/i;
const ERROR_TEXT = /(errors?\.\w+|error\s*&&|isError|fieldState\.error|formState\.errors)/;
const ERROR_A11Y = /aria-invalid|aria-describedby|role=["']alert["']|aria-live|<FormMessage|<FieldError|<ErrorMessage/;
const VIDEO = /<video\b[^>]*>/gi;
const AUTOPLAY = /<(video|audio)\b[^>]*\bautoPlay\b[^>]*>/i;
const MODAL = /\b(isOpen|open|show(Modal)?|modalOpen)\s*&&\s*\(?\s*<div\b[^>]*(fixed|absolute)[^>]*(inset-0|z-50|top-0)/;
const DIALOG_LIB = /@radix-ui\/react-dialog|@headlessui\/react|react-aria|<dialog\b|role=["']dialog["']|@reach\/dialog|@mui\/material|@chakra-ui|vaul|cmdk/;
const SESSION_TIMEOUT = /(setTimeout|setInterval)\([^)]{0,200}(signOut|logout|logOut|sign_out|expireSession)/;
const TIMEOUT_WARNING = /(session (is )?(about to|will) expire|stay signed in|extend (your )?session|you'?ll be signed out)/i;
const PUZZLE_CAPTCHA = /(react-google-recaptcha|recaptcha\/api\.js|g-recaptcha|@hcaptcha\/react-hcaptcha|hcaptcha\.com\/1\/api\.js|slider[- ]captcha|puzzle[- ]captcha|svg-captcha)/i;
const CAPTCHA_ALT = /(turnstile|recaptcha\/enterprise|recaptcha v3|grecaptcha\.execute|size=["']invisible["']|passkey|magic link|signInWithOtp)/i;
const RN_TOUCH = /<(TouchableOpacity|TouchableHighlight|Pressable|TouchableWithoutFeedback)\b(?![^>]*\baccessibility(Label|Role)\b)[^>]*>\s*<(Image|Icon|Ionicons|MaterialIcons|Feather|FontAwesome|Svg)\b/;
const FONT_SCALE_OFF = /allowFontScaling\s*=\s*\{\s*false\s*\}|maxFontSizeMultiplier\s*=\s*\{\s*1(\.0)?\s*\}/;
const ORIENTATION_LOCK = /"orientation"\s*:\s*"(portrait|landscape)"|lockAsync\(\s*ScreenOrientation\.OrientationLock\.(PORTRAIT|LANDSCAPE)/;
const ADJUSTMENTS = /(reasonable adjustments?|accessibility (statement|help|support)|if you (have|need) (any )?(accessibility|access) (needs|requirements)|alternative format)/i;

export const accessibilityCodeCheck: Check = {
  name: "accessibility-code",
  ids: ["ACC-04", "ACC-05", "ACC-07", "ACC-08", "ACC-09", "ACC-12", "ACC-13", "ACC-14", "ACC-16", "ACC-18", "ACC-19", "ACC-22"],
  run(ctx) {
    const out: Finding[] = [];
    const ui = uiFiles(ctx);
    const files = code(ctx);
    const all = files.map((f) => f.content).join("\n");

    const click = first(ui, CLICK_DIV);
    if (click) {
      out.push(issue("ACC-04", "Clickable element that keyboards can't reach", "Something that isn't a button or link has a click handler but no keyboard support. Keyboard and switch users can't use it.", "Use a <button> (or <a> for links) instead. If you can't, add role=\"button\", tabIndex={0} and an onKeyDown for Enter and Space.", click));
    }
    const noFocus = ui.find((f) => OUTLINE_NONE.test(f.content) && !FOCUS_STYLE.test(f.content));
    if (noFocus && !files.some((f) => /\.css$/.test(f.path) && /:focus-visible/.test(f.content))) {
      const m = OUTLINE_NONE.exec(noFocus.content)!;
      out.push(issue("ACC-05", "Focus outline removed with nothing in its place", "Keyboard users rely on the focus outline to see where they are. This removes it without adding another focus style.", "Keep outline-none only alongside a visible focus style such as focus-visible:ring-2.", { file: noFocus, index: m.index, match: m[0] }));
    }
    // Skip dots that sit right next to words, like a green dot before "Watched".
    let colour: { file: (typeof ui)[number]; index: number; match: string } | undefined;
    for (const f of ui) {
      for (const m of f.content.matchAll(new RegExp(COLOUR_ONLY.source, "gi"))) {
        const after = f.content.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 120);
        const before = f.content.slice(Math.max(0, (m.index ?? 0) - 300), m.index ?? 0);
        if (/^\s*([A-Za-z]|\{|<span[^>]*sr-only)/.test(after) || /sr-only|aria-hidden=["{]?["']?true/.test(before)) continue;
        colour = { file: f, index: m.index ?? 0, match: m[0] };
        break;
      }
      if (colour) break;
    }
    if (colour) {
      out.push(issue("ACC-07", "Status shown by colour alone", "Red and green alone can't be told apart by many colour-blind people.", "Add a word or icon next to the colour, for example \"Failed\" or a cross.", colour));
    }
    const formErr = ui.find((f) => ERROR_TEXT.test(f.content) && /<form\b|onSubmit|useForm/.test(f.content) && !ERROR_A11Y.test(f.content));
    if (formErr) {
      const m = ERROR_TEXT.exec(formErr.content)!;
      out.push(issue("ACC-08", "Form errors aren't announced to screen readers", "Error messages are shown, but not linked to their fields or announced, so screen reader users don't know what went wrong.", "Add aria-invalid and aria-describedby on fields with errors, and role=\"alert\" on the message.", { file: formErr, index: m.index, match: m[0] }));
    }
    for (const f of ui) {
      for (const m of f.content.matchAll(VIDEO)) {
        const end = f.content.indexOf("</video>", m.index ?? 0);
        const inner = end > 0 ? f.content.slice(m.index ?? 0, end) : m[0];
        if (!/<track\b[^>]*kind=["'](captions|subtitles)/i.test(inner) && !/\bmuted\b/.test(m[0])) {
          out.push(issue("ACC-09", "Video without captions", "Videos with speech need captions for deaf and hard of hearing viewers.", "Add a <track kind=\"captions\"> with a captions file, or burn captions into the video.", { file: f, index: m.index ?? 0, match: m[0] }));
          break;
        }
      }
      if (out.some((x) => x.checkId === "ACC-09")) break;
    }
    const modal = first(ui, MODAL);
    if (modal && !DIALOG_LIB.test(all + JSON.stringify(ctx.packageJson ?? {}))) {
      out.push(issue("ACC-12", "Pop-up isn't a proper dialog", "A hand-built pop-up with no dialog role won't be announced, won't hold keyboard focus and often can't be closed with Escape.", "Use <dialog> or an accessible dialog component (Radix, Headless UI), or add role=\"dialog\", aria-modal, focus handling and Escape to close.", modal));
    }
    const auto = first(ui, AUTOPLAY);
    if (auto && !/\bcontrols\b/.test(auto.match)) {
      out.push(issue("ACC-13", "Auto-playing media with no controls", "Media that plays by itself must be easy to pause or stop.", "Add controls, or don't autoplay. Autoplaying video should also be muted.", auto));
    }
    const timeout = first(files, SESSION_TIMEOUT);
    if (timeout && !TIMEOUT_WARNING.test(all)) {
      out.push(issue("ACC-14", "Sign-out timer with no warning", "Signing people out on a timer without warning makes the app unusable for people who need more time.", "Warn before the session ends and let people extend it with one click.", timeout));
    }
    const captcha = first(files, PUZZLE_CAPTCHA);
    if (captcha && !CAPTCHA_ALT.test(all)) {
      out.push(issue("ACC-16", "Sign-up depends on a puzzle CAPTCHA", "Image and puzzle CAPTCHAs block many disabled users from signing up or signing in.", "Use an invisible check such as Cloudflare Turnstile or reCAPTCHA v3, or offer another route like a magic link.", captcha));
    }

    // ACC-18: PDFs without tags.
    const pdfFiles = ctx.binary?.filter((b) => /\.pdf$/i.test(b.path)) ?? [];
    for (const b of pdfFiles) {
      if (!isTaggedPdf(b.bytes)) {
        out.push(issue("ACC-18", "PDF without accessibility tags", "Untagged PDFs can't be read properly by screen readers.", "Export the PDF with tags turned on (Word and Google Docs can), or publish the content as a web page instead.", { path: b.path }));
        break;
      }
    }

    if (appKind(ctx).mobile) {
      const touch = first(files, RN_TOUCH);
      const scale = first(files, FONT_SCALE_OFF);
      const orient = ctx.files.find((f) => ORIENTATION_LOCK.test(f.content));
      if (touch || scale || orient) {
        const what = [touch && "icon buttons with no screen reader label", scale && "text that ignores the phone's text size", orient && "screen orientation locked"].filter(Boolean).join(", ");
        out.push(issue("ACC-19", "Phone app accessibility gaps", `We found ${what}.`, "Add accessibilityLabel to icon buttons, let text scale with the system setting, and allow both orientations unless the feature needs one.", touch ?? scale ?? { path: orient!.path }));
      }
    }

    const words = siteText(ctx);
    if (words.length > 2000 && !ADJUSTMENTS.test(words) && !ctx.allPaths.some((p) => /accessibility/i.test(p))) {
      out.push(issue("ACC-22", "No way to ask for help with access needs", "UK equality law expects reasonable adjustments for disabled customers, with no size threshold. People need to know how to ask.", "Add an accessibility statement or contact line: how to get help or information in another format.", { path: ui[0]?.path ?? "package.json" }));
    }
    return out;
  },
};

/** True if a PDF has a structure tree or says it's marked (tagged). */
export function isTaggedPdf(bytes: Buffer): boolean {
  const head = bytes.toString("latin1");
  if (/\/StructTreeRoot|\/MarkInfo\s*<<[^>]*\/Marked\s+true/.test(head)) return true;
  // Object streams may compress the catalog; look inside small ones.
  for (const m of head.matchAll(/stream\r?\n/g)) {
    const start = (m.index ?? 0) + m[0].length;
    const end = head.indexOf("endstream", start);
    if (end < 0 || end - start > 200_000) continue;
    try {
      const text = inflateSync(bytes.subarray(start, end)).toString("latin1");
      if (/\/StructTreeRoot|\/Marked\s+true/.test(text)) return true;
    } catch {
      // not a deflate stream
    }
  }
  return false;
}
