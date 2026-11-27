import type { Check, Finding } from "../types";
import { code } from "./helpers";
import { first, issue, siteText, uiFiles } from "./kit";
import { detectProfile } from "@/coverage/profile";

// AI features: labelling generated media, safety filters, chatbot notices,
// crisis handling, professional claims, retention and human contact.

const AI_CALL = /(chat\.completions\.create|responses\.create|messages\.create|generateText|streamText|generateObject|images\.generate|replicate\.run|fal\.(run|subscribe))\(/;
const MODERATION = /moderations\.create|omni-moderation|text-moderation|safety_settings|safetySettings|HarmCategory|content_?filter|moderat(e|ion)\(|perspective api|rekognition\.detectModerationLabels/i;
const C2PA = /c2pa|content credentials|contentauth|\bxmp\b|IPTC|digitalSourceType|trainedAlgorithmicMedia|synthid|watermark/i;
const AI_LABEL = /(ai[- ]generated|generated (by|with) ai|made with ai|created (by|with) ai|ai image|synthetic|\bai\b label)/i;
const NOT_HUMAN = /(i'?m an ai|i am an ai|you'?re (talking|chatting) (to|with) an ai|this is an ai|ai assistant|not a (real )?(person|human)|automated assistant|powered by ai)/i;
const CRISIS = /(samaritans|116 ?123|988|crisis (line|text|helpline)|suicide (prevention|hotline|helpline)|self[- ]harm|emergency services|shout 85258|findahelpline)/i;
const PROFESSIONAL = /(you are|act as|you'?re) (a |an )?(licensed |qualified |certified )?(therapist|psychologist|psychiatrist|counsell?or|doctor|physician|nurse|lawyer|attorney|solicitor|financial advis[eo]r|accountant)/i;
const LIMITS = /(not (a substitute for|medical|legal|financial) advice|consult (a|your) (doctor|lawyer|solicitor|professional|advis[eo]r)|for (general )?information(al)? (purposes )?only|not (a )?(licensed|qualified))/i;
const ADVICE_DOMAIN = /\b(medical|diagnos|symptom|legal advice|contract review|tax advice|investment advice|financial advice|treatment)\b/i;
const OVERCLAIM = /\b(100% accurate|always (accurate|right|correct)|never (wrong|makes mistakes)|guaranteed (results|accuracy)|replaces? (your )?(lawyer|doctor|accountant|therapist)|human[- ]level accuracy|error[- ]free)\b/i;
const STORE_TRUE = /\bstore\s*:\s*true\b/;
const VOICE_FACE = /(voice[_ -]?clon|clone (a |your |any )?voice|voices\.add|ivc|instant voice|face ?swap|faceswap|deepfake|lip[- ]?sync|avatar from (a )?photo)/i;
const LIKENESS_CONSENT = /(consent|permission|authori[sz]e)[^.]{0,80}(voice|likeness|face|image of)|(own|your own) voice/i;
const AGE_GATE = /(date of birth|dob|birth_?date|age verification|verify (your )?age|are you (over )?1[38]|i am (over )?1[38]|age_?gate|minimum age)/i;
const HUMAN_ROUTE = /(talk to (a )?(human|person|someone)|speak to (a )?(human|person|agent)|contact (our )?(support|team)|human agent|escalat(e|ion)|handoff|hand off|live agent)/i;
const SUPPORT_AI = /(support|help ?desk|customer service|complaints?|cancel(lation)?|refund)[^\n]{0,60}(ai|assistant|bot|agent)|(ai|assistant|bot|agent)[^\n]{0,60}(support|help ?desk|customer service|complaints?|cancel(lation)?|refund)/i;

export const aiSafetyCheck: Check = {
  name: "ai-safety",
  ids: ["AIX-02", "AIX-03", "AIX-07", "AIX-09", "AIX-10", "AIX-11", "AIX-12", "AIX-13", "AIX-14", "AIX-16", "AIX-18", "AIX-23"],
  run(ctx) {
    const out: Finding[] = [];
    const profile = detectProfile(ctx);
    if (!profile.ai && !profile.aiMedia) return out;
    const files = code(ctx);
    const all = files.map((f) => f.content).join("\n");
    const words = siteText(ctx);
    const call = first(files, AI_CALL);

    if (profile.aiMedia) {
      const gen = first(files, /images\.generate|replicate\.run|fal\.(run|subscribe)|text[- ]to[- ](speech|image|video)|elevenlabs|stability/i);
      if (!C2PA.test(all)) {
        out.push(issue("AIX-02", "Generated media has no machine-readable AI marking", "From August 2026 the EU AI Act requires AI-generated images, audio, video and text to be marked in a machine-readable way.", "Add C2PA content credentials or metadata to generated files (many providers can add this), and keep any watermark the model adds.", gen));
      }
      if (!AI_LABEL.test(words)) {
        out.push(issue("AIX-03", "Generated media isn't labelled as AI", "Realistic generated or edited images, audio or video of people, places or events must be clearly labelled as artificial.", "Show a visible \"AI-generated\" label on generated media wherever it's displayed or downloaded.", gen));
      }
      if (/images\.generate|replicate\.run|fal\.(run|subscribe)|stability|flux|sdxl/i.test(all) && !MODERATION.test(all)) {
        out.push(issue("AIX-07", "Image generation with no safety filter", "Image generators without prompt and output filtering can be used to make intimate images of real people or child abuse material, which is a criminal offence to create or share.", "Run prompts and outputs through a moderation API, block real-person and minor-related prompts, and keep the provider's safety settings on.", gen));
      }
      if (VOICE_FACE.test(all) && !LIKENESS_CONSENT.test(all + words)) {
        out.push(issue("AIX-18", "Voice or face cloning without consent checks", "Cloning someone's voice or face without consent can break likeness and publicity laws, and the UK and US have new deepfake offences.", "Require users to confirm they are the person or have written permission, and keep a record.", first(files, VOICE_FACE)));
      }
    }

    if (profile.chatbot) {
      if (profile.companion && !(NOT_HUMAN.test(all + words) && CRISIS.test(all))) {
        out.push(issue("AIX-09", "Companion chatbot without required safeguards", "Companion chatbots need a clear notice that the user is talking to an AI, a self-harm response protocol, and protections for minors. California and New York now require these.", "Show a clear non-human notice (and repeat it in long chats), detect self-harm and point to crisis lines, and keep minors out or apply stricter limits.", call));
      }
      const pro = first(files, PROFESSIONAL);
      if (pro) {
        out.push(issue("AIX-10", "AI presented as a licensed professional", "The AI's instructions tell it to act as a therapist, doctor, lawyer or similar. Presenting AI as a licensed professional is misleading and, in several US states, illegal for therapy.", "Describe it as an AI assistant, not a professional, and say it isn't a substitute for one.", pro));
      }
      if (!CRISIS.test(all)) {
        out.push(issue("AIX-11", "No crisis response in the chatbot", "Conversational AI should recognise when a user mentions suicide or self-harm and point them to help.", "Add a check for self-harm topics that replies with crisis resources (for example Samaritans 116 123 in the UK, 988 in the US).", call));
      }
      if (!AGE_GATE.test(all + words)) {
        out.push(issue("AIX-12", "Chatbot open to children with no age check", "AI chat features reachable by children need age assurance or a risk assessment, under the UK Online Safety Act and new US state laws.", "Add an age check before chat, or restrict chat to adults and say so in your terms.", call));
      }
      if (ADVICE_DOMAIN.test(all) && !LIMITS.test(all + words)) {
        out.push(issue("AIX-13", "AI gives advice with no clear limits", "The AI handles medical, legal or financial topics but we found no statement of its limits.", "Tell the model to stay general and recommend a professional, and show users that answers aren't professional advice.", call));
      }
    }
    if (profile.ai) {
      const over = first(uiFiles(ctx), OVERCLAIM);
      if (over) {
        out.push(issue("AIX-14", "Marketing overstates what the AI can do", "Claims like \"100% accurate\" or \"replaces your lawyer\" are misleading. The US FTC has fined companies for AI overclaims.", "Describe what the AI does and its limits honestly.", over));
      }
      const stored = first(files, STORE_TRUE);
      if (stored) {
        out.push(issue("AIX-16", "AI requests are stored by the provider", "store: true keeps a copy of every prompt and response with the provider. Users' data then sits with a third party longer than needed.", "Remove store: true unless you need it, and say in your privacy policy how long the AI provider keeps data.", stored));
      }
      if (SUPPORT_AI.test(all + words) && !HUMAN_ROUTE.test(all + words)) {
        out.push(issue("AIX-23", "AI support with no way to reach a human", "When an AI handles complaints, refunds or cancellations, customers need a way to reach a person. EU and US rules are moving to require it.", "Add a clear \"Talk to a person\" option that hands the conversation to you.", call));
      }
    }
    return out;
  },
};
