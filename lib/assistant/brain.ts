/*
  The assistant's local brain. Runs in the browser with no model and no network, so the hosted demo
  answers well without an API key. It understands English, Hinglish and Hindi, scores intents with
  synonyms, pulls numbers and units out of the question, reruns the engine for what-if questions,
  remembers the last topic for follow-ups, and answers with structured blocks: tables, charts,
  formulas, steps and an action plan the copilot can run on screen.

  It never invents a number: everything comes from the plant context (the same engine the screens
  use), the glossary, the platform guide, or the measured validation results.
*/

import { decide, inr, type DecisionInputs } from "@/lib/engine/decision";
import { GLOSSARY, findTerms, type Term } from "@/lib/learn/glossary";
import { PAGES, findPages } from "@/lib/learn/platform";
import type { PlantContext } from "./facts";

/* ---------------- answer format (shared with the Claude path and the renderer) ---------------- */

export type Action =
  | { kind: "go"; path: string }
  | { kind: "setDecision"; key: DecisionKey; value: number }
  | { kind: "setScenario"; value: "normal" | "degraded" }
  | { kind: "focusMachine"; name: string }
  | { kind: "click"; name: string }
  | { kind: "stagger"; value: number }
  | { kind: "runValidation" }
  | { kind: "tour"; tour: "full" | "owner" | "supervisor" | "evaluator" }
  | { kind: "sendWhatsApp" };

export type Block =
  | { type: "md"; md: string }
  | { type: "table"; title?: string; columns: string[]; rows: string[][]; align?: ("l" | "r")[] }
  | { type: "bars"; title: string; items: { label: string; value: number; color?: string }[]; format: "inr" | "pct" | "num"; unit?: string }
  | { type: "ladder"; strength: number; tag: string }
  | { type: "formula"; tex: string; caption?: string }
  | { type: "steps"; title: string; items: string[] }
  | { type: "facts"; ids: string[] }
  | { type: "links"; items: { label: string; href: string }[] }
  | { type: "actions"; title: string; actions: Action[]; auto: boolean };

export type Answer = { blocks: Block[]; intents: string[]; lang: "en" | "hi" };

export type DecisionKey = "unplannedDowntimeH" | "contributionPerH" | "partCost" | "labourPlanned" | "secondaryDamage" | "deliveryPenalty" | "plannedDowntimeH" | "plannedOverlap" | "emergencyLabourFactor" | "expressPartPremium";
export const DECISION_LABEL: Record<DecisionKey, string> = {
  unplannedDowntimeH: "Unplanned downtime",
  contributionPerH: "Machine contribution",
  partCost: "Part cost",
  labourPlanned: "Planned labour",
  secondaryDamage: "Secondary damage if it fails",
  deliveryPenalty: "Missed-delivery penalty",
  plannedDowntimeH: "Planned downtime",
  plannedOverlap: "Planned window overlaps production",
  emergencyLabourFactor: "Emergency labour factor",
  expressPartPremium: "Express part premium",
};

/* ---------------- understanding ---------------- */

// Hinglish and Hindi words mapped onto English cue words before intent scoring
const MAP: [RegExp, string][] = [
  [/\b(kyu|kyun|kyon|kiu)\b|क्यों|क्यूँ/g, " why "],
  [/\b(kitna|kitni|kitne)\b|कितना|कितनी|कितने/g, " how much "],
  [/\b(kharcha|kharch|kharche|lagat|paisa|paise)\b|खर्च|ख़र्च|लागत|पैसा|पैसे|रुपये|रुपए/g, " cost "],
  [/\b(kab|kab tak)\b|कब/g, " when "],
  [/\b(kaise|kese)\b|कैसे/g, " how "],
  [/\b(kya hai|matlab|meaning)\b|क्या है|मतलब|अर्थ/g, " what is "],
  [/\b(agar|yadi)\b|अगर|यदि/g, " if "],
  [/\b(ghante|ghanta|ghanton)\b|घंटे|घंटा|घंटों/g, " hours "],
  [/\b(din)\b|दिन/g, " days "],
  [/\b(bijli|light bill)\b|बिजली/g, " electricity energy "],
  [/\b(dikhao|dikhaiye|dikha|batao|bataiye)\b|दिखाओ|दिखाइए|दिखा|बताओ|बताइए/g, " show "],
  [/\b(chalao|chalaiye|karo|kar do|badlo|badal do)\b|चलाओ|चलाइए|करो|बदलो/g, " run set "],
  [/\b(theek|thik|sudhar|marammat)\b|ठीक|मरम्मत/g, " repair "],
  [/\b(band|ruk|rukna|rok)\b|बंद|रुक/g, " stop down "],
  [/\b(kahan|kaha)\b|कहाँ|कहां/g, " where "],
  [/\b(sahi|sach|asli)\b|सही|सच|असली/g, " real accurate "],
  [/\b(machine|mashin)\b|मशीन/g, " machine "],
  [/टैग/g, " tag "],
  [/बेयरिंग/g, " bearing "],
  [/उत्पादकता|उत्पादन/g, " oee productivity "],
  [/मंज़ूर|मंजूर|मंज़ूरी|मंजूरी|approval/g, " approve "],
  [/मालिक|malik/g, " owner "],
  [/मिस्त्री|mistri/g, " mistri technician "],
  [/सेंसर/g, " sensor "],
  [/कार्बन/g, " carbon "],
];

type Intent =
  | "status" | "explain_tag" | "cost" | "whatif" | "next_steps" | "timing" | "oee" | "energy" | "carbon"
  | "define" | "guide" | "sensors" | "accuracy" | "approve" | "real" | "machines" | "help" | "tour";

const RULES: { intent: Intent; cues: [RegExp, number][] }[] = [
  { intent: "explain_tag", cues: [[/\bwhy\b/, 2], [/\b(tag|orange|attention|inspect|red|flag|flagged|alarm|alert|warning)\b/, 3], [/\b(wrong|problem|issue|fault|failing|sick|bad|noise|vibrat)/, 2], [/\b(bearing|spindle)\b/, 1]] },
  { intent: "cost", cues: [[/\b(cost|price|rupee|money|expens|cheap|saving|save|worth|loss|lose|afford)/, 3], [/\bhow much\b/, 2], [/\b(break ?down|wait|ignore|delay|postpone|later)\b/, 2], [/₹|\brs\.?\b|lakh|crore/, 2]] },
  { intent: "whatif", cues: [[/\b(what if|if|suppose|assume|instead|scenario|change|set|make it)\b/, 2], [/\b\d[\d,.]*\s*(h|hr|hrs|hours|₹|rs|k|lakh|%|days)\b|₹\s*\d/, 3]] },
  { intent: "next_steps", cues: [[/\b(what (should|do|to)|next|do now|fix|repair|recommend|action|steps|plan|check|order|part)\b/, 3]] },
  { intent: "timing", cues: [[/\b(when|how long|days|weeks|time left|fail soon|urgent|remaining|life|before it)\b/, 3]] },
  { intent: "oee", cues: [[/\b(oee|productiv|efficien|output|availability|performance|quality|losses|utili[sz])/, 4]] },
  { intent: "energy", cues: [[/\b(energy|electric|power|bill|kwh|kva|demand|peak|leak|compressor|idle|stagger|tariff)/, 4]] },
  { intent: "carbon", cues: [[/\b(carbon|co2|co₂|emission|cbam|scope ?2|green|climate)/, 4]] },
  { intent: "define", cues: [[/\bwhat (is|are|does)\b|\bwhat's\b/, 2], [/\b(mean|meaning|define|explain|simple words|in simple|layman|eli5|understand)\b/, 3]] },
  { intent: "guide", cues: [[/\b(where|which page|how do i|how to|how can i|take me|open|go to|navigate|find|feature|use the|platform|app)\b/, 3], [/\bshow\b/, 1]] },
  { intent: "sensors", cues: [[/\b(sensor|accelerometer|clamp|thermocouple|esp32|hardware|install|wiring|device|iepe|ct\b)/, 4]] },
  { intent: "accuracy", cues: [[/\b(accura|trust|reliab|valid|proof|prove|false alarm|test|correct|real data|cwru|how good|confiden)/, 4]] },
  { intent: "approve", cues: [[/\b(approve|approval|owner|whatsapp|role|sign in|login|permission|who can|pin|mistri|supervisor)\b/, 3]] },
  { intent: "real", cues: [[/\b(real|fake|simulat|demo|actual|live data|is this)\b/, 2], [/\b(simulated|simulation)\b/, 2]] },
  { intent: "machines", cues: [[/\b(machines|all machines|other machine|which machine|floor|plant|shop|compare)\b/, 3]] },
  { intent: "status", cues: [[/\b(status|summary|overview|how is|how are|today|situation|update|brief|health)\b/, 3]] },
  { intent: "tour", cues: [[/\b(tour|film|demo me|walk me|show me around|watch)\b/, 3]] },
  { intent: "help", cues: [[/\b(help|hi|hello|hey|namaste|what can you|who are you|capabilit)\b/, 3], [/नमस्ते/, 3]] },
];

export function normalise(q: string) {
  let t = ` ${q.toLowerCase()} `;
  for (const [re, rep] of MAP) t = t.replace(re, rep);
  return t.replace(/\s+/g, " ");
}

/** numbers with their nearby words, e.g. "72 hours", "₹4,000 an hour", "1.5 lakh" */
export function numbers(q: string) {
  const out: { value: number; unit: string; around: string }[] = [];
  const re = /(₹|rs\.?\s*)?(\d+(?:[,]\d{2,3})*(?:\.\d+)?)\s*(lakh|lac|crore|k|hours?|hrs?|h|घंटे|ghante|days?|din|%|percent|kva|min(?:ute)?s?|₹\/h|\/h)?/gi;
  for (const m of q.matchAll(re)) {
    let v = Number(m[2].replace(/,/g, ""));
    const unit = (m[3] ?? "").toLowerCase();
    if (/lakh|lac/.test(unit)) v *= 1e5;
    if (/crore/.test(unit)) v *= 1e7;
    if (unit === "k") v *= 1e3;
    const i = m.index ?? 0;
    out.push({ value: v, unit: m[1] ? "₹" + unit : unit, around: q.slice(Math.max(0, i - 40), i + m[0].length + 30).toLowerCase() });
  }
  return out;
}

function decisionChanges(q: string, base: DecisionInputs): Partial<Record<DecisionKey, number>> {
  const ch: Partial<Record<DecisionKey, number>> = {};
  for (const n of numbers(q)) {
    const a = n.around;
    if (/hour|hrs?\b|\bh\b|घंटे|ghante|down|band|outage/.test(n.unit + " " + a) && !/per hour|\/h|an hour|contribution|earn/.test(a)) ch.unplannedDowntimeH = n.value;
    else if (/contribution|per hour|\/h|an hour|earn|margin/.test(a)) ch.contributionPerH = n.value;
    else if (/penalt/.test(a)) ch.deliveryPenalty = n.value;
    else if (/damage/.test(a)) ch.secondaryDamage = n.value;
    else if (/labou?r|mistri|technician/.test(a)) ch.labourPlanned = n.value;
    else if (/part|bearing|spare/.test(a)) ch.partCost = n.value;
    else if (/days?|din/.test(n.unit)) ch.unplannedDowntimeH = n.value * 24;
  }
  // a bare multiplier like "twice as long"
  if (/twice|double|2x|दोगुना/.test(q.toLowerCase()) && ch.unplannedDowntimeH === undefined) ch.unplannedDowntimeH = base.unplannedDowntimeH * 2;
  if (/half|आधा/.test(q.toLowerCase()) && ch.unplannedDowntimeH === undefined) ch.unplannedDowntimeH = Math.round(base.unplannedDowntimeH / 2);
  return ch;
}

const DO_VERB = /\b(show|set|run|open|take me|go to|change|do it|on screen|demo|try|simulate|make it|chalao|karo)\b/;

function score(t: string) {
  return RULES.map((r) => ({ intent: r.intent, s: r.cues.reduce((acc, [re, w]) => acc + (re.test(t) ? w : 0), 0) })).sort((a, b) => b.s - a.s);
}

/* ---------------- memory for follow-ups ---------------- */

export type Memory = { last?: Intent[]; whatif?: Partial<Record<DecisionKey, number>>; term?: string };

/* ---------------- answering ---------------- */

const pct = (v: number) => `${Math.round(v * 100)}%`;
const n2 = (v: number) => (Math.abs(v) >= 100 ? Math.round(v).toLocaleString("en-IN") : Math.abs(v) < 0.1 ? v.toFixed(4) : v.toFixed(2));

export function answer(question: string, ctx: PlantContext, mem: Memory, lang: "en" | "hi"): { answer: Answer; mem: Memory } {
  const hi = lang === "hi" || /[ऀ-ॿ]/.test(question);
  const L = (en: string, h: string) => (hi ? h : en);
  const t = normalise(question);
  const ranked = score(t);
  const terms = findTerms(question + " " + t);
  const pages = findPages(t);
  const changes = decisionChanges(question, ctx.inputs);
  const wantsDo = DO_VERB.test(t);

  let intents: Intent[] = ranked.filter((r) => r.s >= 3).slice(0, 2).map((r) => r.intent);
  if (Object.keys(changes).length && (intents.includes("cost") || intents.includes("whatif") || /\bif\b|what about|and if|aur/.test(t) || mem.last?.includes("whatif") || mem.last?.includes("cost"))) intents = ["whatif" as Intent, ...intents.filter((i) => i !== "whatif" && i !== "cost")].slice(0, 2);
  // a definition question about a known term beats generic cues
  if (terms.length && (ranked[0].intent === "define" || /what is|mean|explain|samjha/.test(t))) intents = ["define" as Intent, ...intents.filter((i) => i !== "define")].slice(0, 2);
  // follow-up with no clear topic: reuse the last one
  if (!intents.length && mem.last?.length && (/^\s*(and|aur|what about|then|so|ok|why|how)\b/.test(t) || Object.keys(changes).length)) intents = mem.last;
  if (!intents.length && terms.length) intents = ["define"];
  if (!intents.length && pages.length) intents = ["guide"];
  if (!intents.length) intents = ranked[0].s > 0 ? [ranked[0].intent] : ["help"];

  const blocks: Block[] = [];
  const add = (...b: Block[]) => blocks.push(...b);
  const { a, top } = ctx;
  const nextMem: Memory = { ...mem, last: intents };

  for (const intent of intents) {
    switch (intent) {
      case "status":
      case "machines": {
        add({ type: "md", md: L(`**Plant status, Demo Plant 01.** ${ctx.machines.filter((m) => m.tag !== "ok" && m.tag !== "idle").length} of ${ctx.machines.length} machines need attention. CNC-04 is at **${a.tag.toUpperCase()}**: ${top.fault.toLowerCase()}.`, `**प्लांट की स्थिति, डेमो प्लांट 01.** ${ctx.machines.length} में से ${ctx.machines.filter((m) => m.tag !== "ok" && m.tag !== "idle").length} मशीनों पर ध्यान चाहिए। CNC-04 पर **${a.tag.toUpperCase()}** टैग है: ${top.fault.toLowerCase()}।`) });
        add({ type: "table", title: L("Every machine now", "हर मशीन अभी"), columns: ["Machine", "Tag", "OEE today", "Good parts"], rows: ctx.machines.map((m) => [m.name, m.tag.toUpperCase(), m.oee !== undefined ? pct(m.oee) : "—", m.good !== undefined ? String(m.good) : "—"]), align: ["l", "l", "r", "r"] });
        add({ type: "facts", ids: ctx.factIds(["currently carries", "Machines on the floor", "Today's OEE"]) });
        add({ type: "actions", title: L("Show the floor", "फ़्लोर दिखाइए"), actions: [{ kind: "go", path: "/floor" }, { kind: "click", name: "Heat map" }, { kind: "focusMachine", name: "CNC-04" }], auto: wantsDo });
        break;
      }
      case "explain_tag": {
        const support = top.evidence.filter((e) => e.supports);
        add({ type: "md", md: L(`**CNC-04 is at ${a.tag.toUpperCase()} because the evidence points to ${top.fault.replace(/^Possible /, "").toLowerCase()}** (strength ${top.strength.toFixed(2)}). The strongest sign is the knock at the bearing's outer-race frequency: ${support[0] ? `${support[0].label.toLowerCase()} is ${n2(support[0].value)} ${support[0].unit} against a usual ${n2(support[0].baseline)} ${support[0].unit}` : "the envelope at BPFO is far above this machine's baseline"}. Overall vibration has moved much less, which is why a handheld meter would still say 'normal'.`, `**CNC-04 पर ${a.tag.toUpperCase()} टैग इसलिए है क्योंकि सबूत ${top.fault.replace(/^Possible /, "").toLowerCase()} की ओर इशारा करते हैं** (स्ट्रेंथ ${top.strength.toFixed(2)})। सबसे मज़बूत संकेत बेयरिंग की आउटर-रेस फ़्रीक्वेंसी पर खटखट है, जो इस मशीन की सामान्य हालत से कहीं ऊपर है। कुल कंपन बहुत कम बदला है, इसलिए हाथ वाला मीटर अभी भी 'सामान्य' दिखाता।`) });
        add({ type: "table", title: L("The evidence, against this machine's own baseline", "सबूत, इसी मशीन की सामान्य हालत के मुक़ाबले"), columns: ["Signal", "Now", "Usual", "z-score", "Supports"], rows: top.evidence.map((e) => [e.label, `${n2(e.value)} ${e.unit}`, `${n2(e.baseline)} ${e.unit}`, e.z.toFixed(1), e.supports ? "yes" : "no"]), align: ["l", "r", "r", "r", "l"] });
        add({ type: "ladder", strength: top.strength, tag: a.tag });
        add({ type: "formula", tex: String.raw`s=0.5\,\sigma(z_{env})+0.25\,\sigma(z_{kurt})+0.15\,\sigma(z_{rms})+0.1\,\sigma(z_T),\ \ \sigma(z)=1-e^{-z/6}`, caption: L("How the strength is computed; above 0.72 the tag is ATTENTION.", "स्ट्रेंथ ऐसे निकलती है; 0.72 से ऊपर टैग ATTENTION होता है।") });
        add({ type: "md", md: L(`**Rule out first:** ${top.alternatives.join("; ")}.`, `**पहले इन्हें जाँचें:** ${top.alternatives.join("; ")}।`) });
        add({ type: "facts", ids: ctx.factIds(["Top hypothesis", "Evidence for", "currently carries"]) });
        add({ type: "actions", title: L("Walk through the diagnosis on screen", "स्क्रीन पर निदान देखिए"), actions: [{ kind: "go", path: "/diagnosis" }, { kind: "click", name: "Walk me through it" }], auto: wantsDo });
        break;
      }
      case "cost": {
        const r = ctx.result;
        add({ type: "md", md: L(`**Repairing now costs ${inr(r.planned.total)}; waiting for the breakdown costs about ${inr(r.breakdown.total)}.** Planning ahead saves **${inr(r.difference)}** (${(r.breakdown.total / r.planned.total).toFixed(1)}× cheaper), mostly because ${ctx.inputs.unplannedDowntimeH} hours of lost production at ${inr(ctx.inputs.contributionPerH)} per hour is the biggest cost of a breakdown.`, `**अभी मरम्मत का खर्च ${inr(r.planned.total)} है; टूटने तक इंतज़ार करने पर लगभग ${inr(r.breakdown.total)}।** पहले से योजना बनाने पर **${inr(r.difference)}** की बचत (${(r.breakdown.total / r.planned.total).toFixed(1)}× सस्ता)। सबसे बड़ा खर्च है ${ctx.inputs.unplannedDowntimeH} घंटे का रुका उत्पादन, ${inr(ctx.inputs.contributionPerH)} प्रति घंटे के हिसाब से।`) });
        add({ type: "table", title: L("Where the money goes", "पैसा कहाँ जाता है"), columns: ["Item", "Planned (Sunday)", "Breakdown (Tuesday)"], rows: [["Parts", inr(r.planned.parts), `${inr(r.breakdown.parts)} (express ×${ctx.inputs.expressPartPremium})`], ["Labour", inr(r.planned.labour), `${inr(r.breakdown.labour)} (emergency ×${ctx.inputs.emergencyLabourFactor})`], ["Lost production", inr(r.planned.downtime), `${inr(r.breakdown.downtime)} (${ctx.inputs.unplannedDowntimeH} h)`], ["Secondary damage", "—", inr(r.breakdown.damage)], ["Missed-delivery penalty", "—", inr(r.breakdown.penalty)], ["**Total**", `**${inr(r.planned.total)}**`, `**${inr(r.breakdown.total)}**`]], align: ["l", "r", "r"] });
        add({ type: "bars", title: L("Planned vs breakdown", "योजना बनाम टूटना"), format: "inr", items: [{ label: "Planned", value: r.planned.total, color: "#2f8a57" }, { label: "Breakdown", value: r.breakdown.total, color: "#e0573b" }] });
        add({ type: "table", title: L("How sure is the saving? (sensitivity)", "बचत कितनी पक्की है?"), columns: ["If this input moves…", "Saving ranges from"], rows: r.sensitivity.map((s) => [s.label, `${inr(s.low)} to ${inr(s.high)}`]), align: ["l", "r"] });
        add({ type: "facts", ids: ctx.factIds(["Repair decision", "Sensitivity"]) });
        add({ type: "actions", title: L("Open the repair decision", "रिपेयर डिसीज़न खोलिए"), actions: [{ kind: "go", path: "/maintenance" }], auto: wantsDo });
        break;
      }
      case "whatif": {
        const ch = Object.keys(changes).length ? changes : mem.whatif ?? {};
        if (!Object.keys(ch).length) {
          add({ type: "md", md: L("Tell me what to change, for example **\"what if the machine is down for 72 hours?\"** or **\"what if one hour of the machine earns ₹4,000?\"**, and I'll rerun the decision engine.", "बताइए क्या बदलना है, जैसे **\"अगर मशीन 72 घंटे बंद रहे तो?\"**, और मैं डिसीज़न इंजन दोबारा चलाऊँगा।") });
          break;
        }
        const next = { ...ctx.inputs, ...ch };
        const r0 = ctx.result, r1 = decide(next);
        nextMem.whatif = ch;
        const changed = (Object.keys(ch) as DecisionKey[]).map((k) => `${DECISION_LABEL[k]} → ${k.endsWith("H") ? `${ch[k]} h` : inr(ch[k]!)}`).join(", ");
        add({ type: "md", md: L(`**With ${changed}, a breakdown would cost ${inr(r1.breakdown.total)} and planning ahead saves ${inr(r1.difference)}** (was ${inr(r0.difference)}). ${r1.difference > r0.difference ? "Waiting gets more expensive, so the case for the Sunday repair gets stronger." : "The saving shrinks, but planning ahead is still cheaper."}`, `**${changed} के साथ, टूटने का खर्च ${inr(r1.breakdown.total)} होगा और पहले से मरम्मत करने पर ${inr(r1.difference)} की बचत** (पहले ${inr(r0.difference)})।`) });
        add({ type: "table", title: L("Before and after your change", "आपके बदलाव से पहले और बाद"), columns: ["", "Now", "Your scenario", "Change"], rows: [["Planned repair", inr(r0.planned.total), inr(r1.planned.total), inr(r1.planned.total - r0.planned.total)], ["Breakdown", inr(r0.breakdown.total), inr(r1.breakdown.total), inr(r1.breakdown.total - r0.breakdown.total)], ["**Saving by planning**", `**${inr(r0.difference)}**`, `**${inr(r1.difference)}**`, inr(r1.difference - r0.difference)]], align: ["l", "r", "r", "r"] });
        add({ type: "bars", title: L("Your scenario", "आपका परिदृश्य"), format: "inr", items: [{ label: "Planned", value: r1.planned.total, color: "#2f8a57" }, { label: "Breakdown", value: r1.breakdown.total, color: "#e0573b" }] });
        add({ type: "formula", tex: String.raw`C_{break}=${next.expressPartPremium}\cdot${next.partCost}+${next.emergencyLabourFactor}\cdot${next.labourPlanned}+${next.unplannedDowntimeH}\cdot${next.contributionPerH}+${next.secondaryDamage}+${next.deliveryPenalty}=${Math.round(r1.breakdown.total)}` });
        add({ type: "actions", title: L("Set this on the repair screen", "रिपेयर स्क्रीन पर सेट कीजिए"), actions: [{ kind: "go", path: "/maintenance" }, ...(Object.keys(ch) as DecisionKey[]).map((k) => ({ kind: "setDecision" as const, key: k, value: ch[k]! }))], auto: true });
        break;
      }
      case "next_steps": {
        const p = ctx.plan;
        add({ type: "steps", title: L("What to do next", "आगे क्या करें"), items: [L(`**Check:** ${top.nextCheck}`, `**जाँच:** ${top.nextCheck}`), L(`**Plan the window:** ${p.window}.`, `**समय तय करें:** ${p.window}।`), L(`**Parts:** ${p.parts.map((x) => `${x.name} from ${x.supplier}, ${inr(x.price)}, ${x.leadDays} days`).join("; ") || "no part needed"}.`, `**पार्ट्स:** ${p.parts.map((x) => `${x.name}, ${inr(x.price)}, ${x.leadDays} दिन`).join("; ")}।`), L("**Approval:** the supervisor sends the decision to the owner on WhatsApp; only the owner can approve.", "**मंज़ूरी:** सुपरवाइज़र WhatsApp पर मालिक को भेजता है; मंज़ूरी केवल मालिक देते हैं।"), L("**After the repair:** record what was found; the engine learns a new baseline.", "**मरम्मत के बाद:** जो मिला उसे दर्ज करें; इंजन नया बेसलाइन सीखता है।")] });
        add({ type: "facts", ids: ctx.factIds(["next check", "planned window", "work order"]) });
        add({ type: "actions", title: L("Open the work order", "वर्क ऑर्डर खोलिए"), actions: [{ kind: "go", path: "/maintenance" }], auto: wantsDo });
        break;
      }
      case "timing": {
        add({ type: "md", md: ctx.prog.kind === "trend" ? (ctx.prog.alreadyAbove ? L("**The wear trend is already above the end-of-wear level: repair at the earliest window.**", "**घिसाव पहले ही सीमा से ऊपर है: जल्द से जल्द मरम्मत करें।**") : L(`**About ${Math.round(ctx.prog.lo)} to ${Math.round(ctx.prog.hi)} days before the end-of-wear level**, from a trend fit with R² ${ctx.prog.r2.toFixed(2)}. The next planned window is ${ctx.window.daysAway} days away (${ctx.window.label}), ${ctx.window.daysAway < ctx.prog.lo ? "so it is early enough." : "which is close: consider stopping earlier."} This estimate is experimental: a trend, not a guarantee.`, `**घिसाव की सीमा तक लगभग ${Math.round(ctx.prog.lo)} से ${Math.round(ctx.prog.hi)} दिन।** अगली तय विंडो ${ctx.window.daysAway} दिन दूर है। यह अनुमान प्रायोगिक है।`)) : L("**There is no rising wear trend right now, so there is no countdown.** The machine is inside its normal band.", "**अभी घिसाव का कोई बढ़ता रुझान नहीं है।**") });
        add({ type: "formula", tex: String.raw`y(t)=a\,e^{bt}\ \text{or}\ a+b\,t^{c},\qquad \text{trusted only if } R^2\ge0.6`, caption: L("How the time-to-alarm band is estimated", "समय का अनुमान ऐसे लगता है") });
        add({ type: "facts", ids: ctx.factIds(["time-to-alarm", "wear trend", "planned window"]) });
        break;
      }
      case "oee": {
        add({ type: "md", md: L(`**Plant OEE today is ${pct(ctx.plantOee)}.** OEE = availability × performance × quality, worked out from each machine's current clamp alone. CNC-04 is lowest because a failing bearing slows its cycles.`, `**आज प्लांट का OEE ${pct(ctx.plantOee)} है।** OEE = उपलब्धता × रफ़्तार × गुणवत्ता, सिर्फ़ करंट क्लैंप से।`) });
        add({ type: "table", title: L("OEE by machine", "मशीन के हिसाब से OEE"), columns: ["Machine", "Availability", "Performance", "Quality", "OEE"], rows: ctx.shift.map((m) => [m.name, pct(m.oee.availability), pct(m.oee.performance), pct(m.oee.quality), `**${pct(m.oee.oee)}**`]), align: ["l", "r", "r", "r", "r"] });
        add({ type: "bars", title: "OEE", format: "pct", items: ctx.shift.map((m) => ({ label: m.name, value: m.oee.oee, color: m.id === "cnc-04" ? "#e07a2e" : "#5aa6b5" })) });
        add({ type: "facts", ids: ctx.factIds(["OEE"]) });
        add({ type: "actions", title: L("Replay the day on screen", "पूरा दिन स्क्रीन पर देखिए"), actions: [{ kind: "go", path: "/oee" }, { kind: "click", name: "Replay the day" }], auto: wantsDo });
        break;
      }
      case "energy": {
        const save = (ctx.peaks.all - ctx.peaks.stag) * 350;
        add({ type: "md", md: L(`**Two quick wins on the bill.** Staggering restarts after lunch by 6 minutes drops the billed peak from **${ctx.peaks.all.toFixed(1)} to ${ctx.peaks.stag.toFixed(1)} kVA**, about **${inr(save)} a month** at ₹350/kVA. Fixing compressed-air leaks and idle running saves energy every day.`, `**बिल पर दो आसान बचत।** लंच के बाद मशीनों को 6 मिनट के अंतर से चालू करने पर पीक **${ctx.peaks.all.toFixed(1)} से ${ctx.peaks.stag.toFixed(1)} kVA** हो जाता है, यानी लगभग **${inr(save)} महीना**।`) });
        add({ type: "table", title: L("Energy opportunities at ₹8/kWh", "बिजली बचत के मौक़े"), columns: ["Opportunity", "kWh / day", "₹ / year"], rows: ctx.energy.map((o) => [o.id === "leak" ? "Compressed-air leaks (off-hour load)" : o.id === "idle" ? "Machines idling under power" : o.id, o.kWhDay.toFixed(1), inr(o.rupeesYear)]), align: ["l", "r", "r"] });
        add({ type: "formula", tex: String.raw`\Delta C=(${ctx.peaks.all.toFixed(1)}-${ctx.peaks.stag.toFixed(1)})\,\text{kVA}\times ₹350=${inr(save)}\ /\text{month}` });
        add({ type: "facts", ids: ctx.factIds(["peak demand", "Energy opportunities"]) });
        add({ type: "actions", title: L("Show the demand guard", "डिमांड गार्ड दिखाइए"), actions: [{ kind: "go", path: "/energy" }, { kind: "stagger", value: 6 }], auto: wantsDo });
        break;
      }
      case "carbon": {
        const g = GLOSSARY.find((x) => x.id === "scope2")!;
        add({ type: "md", md: L(`**Carbon per part comes from each machine's electricity.** ${g.plain} Karkhana allocates every machine's kWh to the parts it made and multiplies by the grid factor.`, `**हर पार्ट का कार्बन मशीन की बिजली से आता है।** हर मशीन के kWh को उसके बनाए पार्ट्स में बाँटकर ग्रिड फ़ैक्टर से गुणा किया जाता है।`) });
        add({ type: "formula", tex: g.tex!, caption: g.example });
        add({ type: "links", items: [{ label: "Carbon ledger", href: "/carbon" }, { label: "Learn: Scope 2", href: "/learn#term-scope2" }] });
        add({ type: "actions", title: L("Open the carbon ledger", "कार्बन लेजर खोलिए"), actions: [{ kind: "go", path: "/carbon" }], auto: wantsDo });
        break;
      }
      case "define": {
        const list: Term[] = terms.length ? terms.slice(0, 3) : mem.term ? GLOSSARY.filter((g) => g.id === mem.term) : [];
        if (!list.length) {
          add({ type: "md", md: L("Which term? Try BPFO, envelope analysis, kurtosis, robust z-score, OEE, kVA or demand charge. The full list is on the Learn page.", "कौन सा शब्द? जैसे BPFO, कर्टोसिस, OEE, kVA। पूरी सूची Learn पेज पर है।") }, { type: "links", items: [{ label: "Learn: every term", href: "/learn#glossary" }] });
          break;
        }
        nextMem.term = list[0].id;
        for (const g of list) {
          add({ type: "md", md: `### ${g.term}\n${g.plain}\n\n**${L("Why it matters here", "यहाँ क्यों ज़रूरी")}:** ${g.why}` });
          if (g.tex) add({ type: "formula", tex: g.tex, caption: g.example });
          else if (g.example) add({ type: "md", md: `> ${g.example}` });
        }
        if (list.length > 1) add({ type: "table", title: L("Side by side", "साथ-साथ"), columns: ["Term", "In one line", "Group"], rows: list.map((g) => [g.term, g.plain.split(". ")[0] + ".", g.group]) });
        add({ type: "links", items: list.map((g) => ({ label: `Learn: ${g.term.split(" (")[0]}`, href: `/learn#term-${g.id}` })).concat(list[0].href !== "/learn#math" ? [{ label: "Where it is used", href: list[0].href }] : []) });
        break;
      }
      case "guide": {
        const ps = pages.length ? pages.slice(0, 4) : PAGES.filter((p) => ["/floor", "/diagnosis", "/maintenance", "/learn"].includes(p.path));
        add({ type: "md", md: L(pages.length ? `**${ps[0].name}** is the place for that. ${ps[0].what}` : "**Here is how the prototype is organised.** Four places cover most questions:", pages.length ? `इसके लिए **${ps[0].name}** है। ${ps[0].what}` : "**प्रोटोटाइप ऐसे बना है।**") });
        add({ type: "table", title: L("Where to go", "कहाँ जाएँ"), columns: ["Page", "What it is for", "How to use it"], rows: ps.map((p) => [`[${p.name}](${p.path})`, p.what, p.use]) });
        add({ type: "actions", title: L(`Open ${ps[0].name}`, `${ps[0].name} खोलिए`), actions: [{ kind: "go", path: ps[0].path }], auto: wantsDo || /take me|open|go to|le chalo/.test(t) });
        break;
      }
      case "sensors": {
        add({ type: "md", md: L("**Three clip-on sensors and one small computer per machine. Nothing is wired into the controller.**", "**हर मशीन पर तीन क्लिप-ऑन सेंसर और एक छोटा कंप्यूटर। कंट्रोलर में कोई वायरिंग नहीं।**") });
        add({ type: "table", title: L("The kit", "किट"), columns: ["Sensor", "Measures", "Rate", "Karkhana uses it for", "≈ ₹"], rows: [["IEPE accelerometer (100 mV/g)", "Vibration, g", "12.8 kHz", "Bearing impacts at BPFO, imbalance, kurtosis", "16,500"], ["Current clamp SCT-013 ×3", "Motor current, A", "2 kHz", "OEE state, load, kW/kVA, carbon", "1,467"], ["K-type thermocouple + MAX31855", "Temperature, °C", "1 Hz", "Severity; STOP gate above 60 °C", "600"], ["ESP32 edge node", "—", "—", "Samples and posts to /api/telemetry", "499"]], align: ["l", "l", "r", "l", "r"] });
        add({ type: "formula", tex: String.raw`f_{max}=\frac{f_s}{2}=\frac{12{,}800}{2}=6{,}400\ \text{Hz}`, caption: L("Why the accelerometer must sample fast: bearing ringing is at 2–5 kHz.", "तेज़ सैंपलिंग क्यों: बेयरिंग की आवाज़ 2–5 kHz पर है।") });
        add({ type: "links", items: [{ label: "Learn: sensors taken apart", href: "/learn#sensors" }, { label: "Live console", href: "/live" }] });
        add({ type: "actions", title: L("Open the sensor explainer", "सेंसर समझाइए"), actions: [{ kind: "go", path: "/learn#sensors" }], auto: wantsDo });
        break;
      }
      case "accuracy": {
        add({ type: "md", md: L("**Measured, not claimed.** The same engine was scored on runs it had never seen and on real bearing recordings:", "**दावा नहीं, नापा गया।** इंजन को अनदेखे रन और असली बेयरिंग डेटा पर परखा गया:") });
        add({ type: "table", title: L("Validation results", "जाँच के नतीजे"), columns: ["Test", "Result"], rows: [["180 unseen simulated runs, matched conditions", "**99.4%** correct · 0 faults missed · 1 false alarm in 60"], ["Feed varied ±20%", "97.8% correct"], ["Stricter: healthy backlash drifts 4–8 µm", "86.7% (sensitive to a 2 µm shift by design)"], ["Real CWRU bearing data, 14 windows", "**14 of 14** separated; fault 39–50× the noise floor"], ["OEE classifier vs hidden truth", "90.4–95.2% agreement"], ["Speed", "≈145 ms per 1.28 s window"]], align: ["l", "l"] });
        add({ type: "md", md: L("_Limits:_ the simulated runs test the logic, not a factory; the field pilot is the next proof.", "_सीमा:_ सिम्युलेटेड रन तर्क परखते हैं, फ़ैक्टरी नहीं।") });
        add({ type: "actions", title: L("Run 30 fresh tests on screen", "स्क्रीन पर 30 टेस्ट चलाइए"), actions: [{ kind: "runValidation" }], auto: wantsDo || /run|test/.test(t) });
        break;
      }
      case "approve": {
        add({ type: "md", md: L(`**Only the owner can approve, defer or reject a repair**, and the server checks this, not just the screen. You are ${ctx.role ? `signed in as **${ctx.role}**` : "**not signed in**"}.`, `**मरम्मत केवल मालिक मंज़ूर कर सकते हैं**, और सर्वर भी यह जाँचता है। आप ${ctx.role ? `**${ctx.role}**` : "**साइन इन नहीं**"} हैं।`) });
        add({ type: "table", title: L("Who can do what", "कौन क्या कर सकता है"), columns: ["Role", "Can", "Cannot"], rows: [["Owner", "Approve, defer, reject; receives WhatsApp alerts", "—"], ["Supervisor", "Run the floor; send alerts; start and close repairs", "Approve spending"], ["Mistri", "Work orders, findings, outcomes", "Approve spending"]] });
        add({ type: "steps", title: L("How an approval travels", "मंज़ूरी कैसे पहुँचती है"), items: ["Supervisor presses **Send to owner** on the repair screen", "Owner gets WhatsApp with **Approve / Defer / Reject**", "The tap comes back through a signed webhook", "Every open screen updates; the tag turns **SCHEDULED**"] });
        add({ type: "actions", title: L("Sign in", "साइन इन कीजिए"), actions: [{ kind: "go", path: "/signin" }], auto: wantsDo });
        break;
      }
      case "real": {
        add({ type: "md", md: L("**Honest answer: Demo Plant 01 is simulated, the methods are real.**", "**सच: डेमो प्लांट 01 सिम्युलेटेड है, तरीके असली हैं।**") });
        add({ type: "table", columns: ["Area", "Real", "Simulated"], rows: [["Signal processing", "FFT, envelope, statistics; checked on CWRU data", "CNC-04's vibration comes from a physics model"], ["Device data", "/api/telemetry accepts real ESP32 or logger packets", "—"], ["Decisions", "Formulas and sensitivity", "Rupee inputs until the owner enters theirs"], ["WhatsApp, roles", "Real API, signed sessions", "Demo PINs on the hosted prototype"]] });
        add({ type: "links", items: [{ label: "Validation", href: "/validation" }, { label: "Live console", href: "/live" }] });
        break;
      }
      case "tour": {
        add({ type: "md", md: L("**I can play a guided film of the prototype.** Pick one:", "**मैं प्रोटोटाइप की गाइडेड फ़िल्म चला सकता हूँ।**") });
        add({ type: "table", columns: ["Tour", "Best for", "Length"], rows: [["The full story", "Everyone", "≈4 min"], ["For the owner", "Money, approval, savings", "≈90 s"], ["For the supervisor", "Evidence, twin, OEE", "≈2 min"], ["For evaluators", "How it works, why to trust it", "≈2 min"]] });
        add({ type: "actions", title: L("Play the owner tour", "मालिक टूर चलाइए"), actions: [{ kind: "tour", tour: /supervis/.test(t) ? "supervisor" : /evaluat|judge/.test(t) ? "evaluator" : /full|whole|everything/.test(t) ? "full" : "owner" }], auto: wantsDo });
        break;
      }
      case "help":
      default: {
        add({ type: "md", md: L("**Namaste. I know this plant, every page of the prototype, and the maths behind it.** Ask in English or Hindi, directly or roundabout. When a question needs a feature, I can run it on screen for you.", "**नमस्ते। मुझे यह प्लांट, प्रोटोटाइप का हर पेज और उसके पीछे का गणित पता है।** अंग्रेज़ी या हिंदी में पूछिए। ज़रूरत हो तो मैं फ़ीचर स्क्रीन पर चला दूँगा।") });
        add({ type: "table", title: L("Things to try", "ये पूछकर देखिए"), columns: ["Ask", "You get"], rows: [["Why is CNC-04 orange?", "Evidence table, strength, the formula"], ["What if it's down for 72 hours?", "Engine rerun + it sets the repair screen live"], ["Machine band ho gayi to kitna kharcha?", "Cost breakdown in rupees"], ["What does kurtosis mean?", "Plain meaning, formula, example"], ["Show me the demand guard", "Opens Energy and moves the stagger slider"], ["How accurate is this?", "Validation results; can run 30 tests"]] });
      }
    }
  }
  if (!blocks.length) blocks.push({ type: "md", md: L("I could not match that to the plant's data. Try asking about the tag, the cost, OEE, energy or a term.", "मैं इसे प्लांट डेटा से जोड़ नहीं पाया।") });
  return { answer: { blocks, intents, lang: hi ? "hi" : "en" }, mem: nextMem };
}
