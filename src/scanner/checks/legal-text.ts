import type { Check, Finding, RepoContext } from "../types";
import { detectVendors } from "./detect";
import { issue, legal, legalText } from "./kit";
import { detectProfile } from "@/coverage/profile";

// Reads the privacy policy and terms found in the code and checks they say
// what the law requires. These only run when we can find the document; the
// live-site and AI checks cover documents hosted elsewhere.

const POLICY_IDS = ["PRV-02", "PRV-09", "PRV-10", "PRV-12", "PRV-14", "PRV-15", "PRV-23", "PRV-36", "PRV-38", "KID-04", "SCT-03"];
const TERMS_IDS = ["LGL-08", "LGL-09", "LGL-11", "LGL-13", "UGC-05", "UGC-08", "UGC-14", "UGC-17", "PAY-20"];

const REQUIRED: { name: string; re: RegExp }[] = [
  { name: "who you are (the data controller) and how to contact you", re: /(data )?controller|we are [a-z0-9 &.,'-]{2,60}(ltd|limited|llc|inc|gmbh)|contact us at|@[a-z0-9-]+\.[a-z]{2,}/ },
  { name: "what you use data for", re: /we use (your|this|personal) (data|information)|purposes?|why we (collect|use|process)/ },
  { name: "the lawful basis for each use", re: /lawful basis|legal basis|legitimate interests?|performance of (a|the) contract|your consent|legal obligation/ },
  { name: "who you share data with", re: /(share|disclose)[a-z ]{0,30}(with|to)|third[- ]part(y|ies)|processors?|service providers?|recipients?/ },
  { name: "how long you keep data", re: /retain|retention|how long we keep|keep (your|personal) (data|information) (for|until)|delete[d]? (after|within)/ },
  { name: "people's rights (access, correction, deletion, objection, portability)", re: /right (of|to) (access|erasure|rectification|object|data portability|be forgotten)|your rights|access, correct|(request|ask (us )?for) (a copy|deletion|access)|portab/ },
  { name: "the right to complain to the regulator", re: /\bico\b|information commissioner|supervisory authority|data protection authority|lodge a complaint|complain to/ },
];

const UNFAIR: { re: RegExp; what: string }[] = [
  { re: /(we|the company) (are|is|shall) not (be )?(liable|responsible) for (any|all) (loss|damage|damages)( whatsoever)?|in no event (shall|will) [a-z ]{0,30} be liable for any/, what: "a blanket exclusion of all liability" },
  { re: /no refunds?( will be (given|issued|made))?( under any circumstances)?|all sales are final|non-?refundable in all cases/, what: "a \"no refunds\" rule" },
  { re: /(we )?(may|reserve the right to) (change|modify|amend|update) (these terms|this agreement|the terms|prices|the service) at any time(,)? (without|with no) (prior )?notice/, what: "the right to change anything at any time without notice" },
  { re: /(you )?waive (any|all|your) (rights?|claims?)/, what: "a waiver of your customers' legal rights" },
];

const FOREIGN_FORUM =
  /(exclusive jurisdiction of the (state and federal )?courts (of|in|located in) (the state of )?(delaware|california|new york|texas|florida|ireland|singapore)|governed by the laws of the state of|binding (individual )?arbitration|class action waiver|waive (your|the) right to (a jury trial|participate in a class action))/;

export const legalTextCheck: Check = {
  name: "legal-text",
  ids: [...POLICY_IDS, ...TERMS_IDS],
  coverage(ctx) {
    return [...(legal(ctx, "privacy").length ? POLICY_IDS : []), ...(legal(ctx, "terms").length ? TERMS_IDS : [])];
  },
  run(ctx) {
    const findings: Finding[] = [];
    const policyDocs = legal(ctx, "privacy");
    const termsDocs = legal(ctx, "terms");
    const profile = detectProfile(ctx);
    if (policyDocs.length) findings.push(...policyChecks(ctx, policyDocs[0].file.path, legalText(ctx, "privacy"), profile));
    if (termsDocs.length) findings.push(...termsChecks(termsDocs[0].file.path, legalText(ctx, "terms"), profile));
    return findings;
  },
};

function policyChecks(ctx: RepoContext, path: string, text: string, profile: ReturnType<typeof detectProfile>): Finding[] {
  const out: Finding[] = [];
  const where = { path };

  const missing = REQUIRED.filter((r) => !r.re.test(text)).map((r) => r.name);
  if (missing.length) {
    out.push(
      issue(
        "PRV-02",
        `Privacy policy is missing ${missing.length} required part${missing.length === 1 ? "" : "s"}`,
        `UK and EU law list what a privacy policy must say. We couldn't find: ${missing.join("; ")}.`,
        "Add a short section for each missing part. The ICO's privacy notice generator covers all of them.",
        where,
      ),
    );
  }
  if (!/retain|retention|how long we keep|keep (your|personal) (data|information)/.test(text)) {
    out.push(issue("PRV-09", "No retention periods in your privacy policy", "Data should only be kept as long as it's needed, and the policy has to say how long that is.", "State how long you keep each kind of data (for example, account data until deletion plus 30 days, logs for 90 days) and delete it on schedule.", where));
  }
  if (!/(access|delete|deletion|erase|erasure|correct|export|portability|object)/.test(text) || !/@[a-z0-9-]+\.[a-z]{2,}|contact (us|form)|settings/.test(text)) {
    out.push(issue("PRV-10", "No clear way to make data requests", "People can ask to see, correct, delete or export their data, and you must reply within one month. The policy should say how.", "Add a \"Your rights\" section with an email address or form for requests, and say you'll reply within one month.", where));
  }
  if (!/complain|complaint/.test(text)) {
    out.push(issue("PRV-12", "No complaints route in your privacy policy", "Since June 2026, UK controllers must offer a way to complain about how data is handled and acknowledge complaints within 30 days.", "Add how to complain to you (email or form), that you'll acknowledge within 30 days, and that people can also complain to the ICO.", where));
  }
  const vendors = detectVendors(ctx).vendors;
  const named = vendors.some((v) => v.policyNames.some((n) => text.includes(n)));
  if (vendors.length && !named && !/(processors?|service providers?|sub-?processors?|third[- ]part(y|ies))/.test(text)) {
    out.push(issue("PRV-14", "Privacy policy doesn't list the services you use", `Your code uses ${vendors.map((v) => v.name).join(", ")}, but the policy doesn't list the services that handle data for you.`, "Add a list of the services that process personal data (hosting, database, email, analytics, payments, AI) and what each one does.", where));
  }
  const usVendors = vendors.length > 0 || /supabase|vercel|netlify|firebase/i.test(ctx.allPaths.join(" "));
  if (usVendors && !/(transfer|outside (the )?(uk|eea|eu|european)|international|standard contractual clauses|idta|adequacy|data privacy framework)/.test(text)) {
    out.push(issue("PRV-15", "No mention of data sent abroad", "Most hosting, database and analytics services store data in the US or elsewhere outside the UK and EU. The policy must say so and name the safeguard.", "Say which countries data goes to and the safeguard used, for example the UK-US data bridge, standard contractual clauses or the UK IDTA.", where));
  }
  if (profile.ai && !/(artificial intelligence|\bai\b|machine learning|openai|anthropic|gemini|language model)/.test(text)) {
    out.push(issue("PRV-23", "Privacy policy doesn't mention AI", "Your app sends data to an AI service, but the policy doesn't say so, or whether data is used for training.", "Name the AI provider, what data is sent, and whether it's used to train models (and how to opt out if it is).", where));
  }
  const ads = vendors.filter((v) => v.kind === "advertising" || v.kind === "session-replay");
  if (ads.length && /(we (do not|don't|never) (share|sell|disclose)|never (share|sell)) (your )?(personal )?(data|information)/.test(text)) {
    out.push(issue("PRV-36", "Privacy policy promises something the code doesn't match", `The policy says you never share data, but the code sends data to ${ads.map((v) => v.name).join(", ")}. A broken privacy promise counts as deception.`, "Remove the absolute promise, or remove the tools that share data, and describe what really happens.", where));
  }
  const dated = /(last (updated|modified|revised)|effective (date|from)|updated on|updated:)/.test(text) ||
    /(lastUpdated|legalUpdated|updated=|effectiveDate|last_updated)/.test(ctx.files.filter((f) => /privacy|legal/i.test(f.path)).map((f) => f.content).join("\n"));
  if (!dated) {
    out.push(issue("PRV-38", "Privacy policy isn't dated", "People should be able to see when the policy last changed, and be told when it changes.", "Add \"Last updated\" with a date at the top, and email users when you make important changes.", where));
  }
  if (profile.kids && !/(retain|retention|delete)/.test(text)) {
    out.push(issue("KID-04", "Children's data: no retention period stated", "US children's privacy rules require the notice to name who receives children's data and how long it's kept.", "List every third party that receives children's data and state how long you keep it.", where));
  }
  if (profile.sectors.includes("health") && !/consumer health data/.test(text)) {
    out.push(issue("SCT-03", "No consumer health data policy", "Washington's My Health My Data Act and Nevada's similar law need a separate health data privacy policy, linked from the home page, if health data from residents is collected.", "Publish a consumer health data policy and link it from your home page, or block those states.", where));
  }
  return out;
}

function termsChecks(path: string, text: string, profile: ReturnType<typeof detectProfile>): Finding[] {
  const out: Finding[] = [];
  const where = { path };
  const unfair = UNFAIR.filter((u) => u.re.test(text));
  if (unfair.length) {
    const m = text.match(unfair[0].re)?.[0];
    out.push(issue("LGL-08", "Terms contain clauses that are likely unfair", `Your terms include ${unfair.map((u) => u.what).join(", ")}. Under UK and EU consumer law these aren't binding on consumers and can draw regulator attention.`, "Limit liability to a fair amount instead of excluding it, explain refunds in line with the 14-day right to cancel, and give notice before changes.", { path, evidence: m }));
  }
  const forum = text.match(FOREIGN_FORUM)?.[0];
  if (forum) {
    out.push(issue("LGL-09", "Terms send disputes to a foreign court or arbitration", "UK and EU consumers can always use their local courts. A foreign court or arbitration clause doesn't bind them and makes the terms look unfair.", "Say consumers can bring claims in the courts where they live, and keep arbitration for business customers only.", { path, evidence: forum }));
  }
  const noticeText = text.replace(/(without|with no) (any )?(prior )?notice/g, " ");
  if (!/chang[a-z ,]{0,120}(email|notify|tell|inform|notice|let you know)|(email|notify|tell|inform|notice|let you know)[a-z ,]{0,80}chang|we\s?(ll|will) (email|notify|tell) you/.test(noticeText)) {
    out.push(issue("LGL-11", "Terms don't say users are told about changes", "Changing terms without telling users means the new terms may not apply to them.", "Add that you'll email users about important changes, with notice before they apply.", where));
  }
  if (profile.b2b && !/(data processing (agreement|addendum)|\bdpa\b)/.test(text)) {
    out.push(issue("LGL-13", "No data processing agreement for business customers", "Business customers putting their customers' data into your app need a data processing agreement with you.", "Publish a DPA (many templates exist) and link it from your terms, or include its terms there.", where));
  }
  if (profile.ugc) {
    if (!/(prohibited|not allowed|you (must|may) not (post|upload|share)|acceptable use|community (guidelines|rules)|content (rules|policy|standards))/.test(text)) {
      out.push(issue("UGC-05", "Terms don't say what content is banned", "Where users can post, the terms must explain what isn't allowed and how moderation works.", "Add a content rules section: what's banned, how to report, and what happens when rules are broken.", where));
    }
    if (!/(contact point|single point of contact|digital services act|\bdsa\b)/.test(text)) {
      out.push(issue("UGC-08", "No contact point for EU users and authorities", "Under the EU Digital Services Act, services where users share content must publish a single point of contact for authorities and one for users, saying which languages they accept.", "Add a short \"Contact point under the Digital Services Act\" section with an email address and the languages you accept.", where));
    }
    if (!/(dmca|copyright (agent|infringement|complaints?)|notice and takedown)/.test(text)) {
      out.push(issue("UGC-14", "No copyright takedown process in your terms", "To rely on the US safe harbour, you need a registered copyright agent, a takedown process and a repeat infringer policy.", "Add a copyright section with how to send a takedown notice, register an agent with the US Copyright Office, and say repeat infringers are removed.", where));
    }
    if (!/(licen[cs]e|permission) (to|for us to) (host|display|use|store|reproduce)|grant (us|[a-z]+) a [a-z ,-]*licen[cs]e/.test(text)) {
      out.push(issue("UGC-17", "Terms don't give you permission to show users' content", "Without a licence from users, hosting and displaying what they upload can infringe their copyright.", "Add that users grant you a licence to host, store and display their content to run the service, and that they keep ownership.", where));
    }
  }
  if (profile.payments && !/(faulty|not as described|repair|replace(ment)?|price reduction|refund)/.test(text)) {
    out.push(issue("PAY-20", "Terms don't cover faulty digital content", "UK consumers get repair, replacement or a price reduction when digital content is faulty.", "Add what customers can do if something doesn't work, in line with the Consumer Rights Act.", where));
  }
  return out;
}
