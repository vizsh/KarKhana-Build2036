import type { Analysis } from "@/lib/engine/analyze";
import type { DecisionResult } from "@/lib/engine/decision";
import { frameOf } from "./feed";

/*
  Shift briefing: a short spoken summary of the plant, written from engine and twin values
  in English or Hindi. Template sentences only; every number is computed, none is invented.
*/

export type Lang = "en" | "hi";

const rupees = (v: number, lang: Lang) => `${Math.round(v).toLocaleString("en-IN")} ${lang === "hi" ? "रुपये" : "rupees"}`;
const MONTH_HI: Record<string, string> = { Dec: "दिसंबर", Jan: "जनवरी", Nov: "नवंबर" };

export function shiftBriefing(
  lang: Lang,
  now: number,
  a: Analysis,
  d: DecisionResult,
  plan: { actionable: boolean; pending: boolean; slotShort: string },
): string[] {
  const z = a.z.bpfoEnv;
  const comp = frameOf("comp-06", now);
  const pv = frameOf("pv-roof", now);
  const duty = Math.round(comp?.channels.duty ?? 0);
  const kwh = Math.round(comp?.channels.kwhDay ?? 0);
  const ac = pv?.channels.ac ?? 0;
  const zText = (l: Lang) => (z > 99 ? (l === "hi" ? "99 से ज़्यादा" : "more than 99") : z.toFixed(0));
  const [dd, mon] = plan.slotShort.split(" ");

  if (lang === "hi") {
    return [
      "नमस्ते। डेमो प्लांट 01 की शिफ्ट रिपोर्ट।",
      plan.actionable
        ? `सीएनसी-04 पर ध्यान चाहिए। आगे की स्पिंडल बेयरिंग में खराबी के संकेत हैं, जो इस मशीन की सामान्य स्थिति से ${zText("hi")} सिग्मा ऊपर हैं।`
        : "सीएनसी-04 सामान्य रूप से चल रही है।",
      plan.actionable ? `योजना से मरम्मत का खर्च ${rupees(d.planned.total, "hi")} है, जबकि मशीन टूटने पर लगभग ${rupees(d.breakdown.total, "hi")} लग सकते हैं। सुझाया गया समय ${dd} ${MONTH_HI[mon] ?? mon} है।` : "आज किसी मरम्मत की ज़रूरत नहीं है।",
      `कंप्रेसर ${duty} प्रतिशत समय लोड पर है और रोज़ लगभग ${kwh} यूनिट बिजली ले रहा है।`,
      ac > 0.2 ? `छत का सोलर अभी ${ac.toFixed(1)} किलोवाट बना रहा है।` : "अभी छत का सोलर बिजली नहीं बना रहा है।",
      plan.pending ? "एक मरम्मत आपकी मंज़ूरी का इंतज़ार कर रही है।" : "कुछ भी आपकी मंज़ूरी के लिए बाकी नहीं है।",
    ];
  }
  return [
    "Good morning. Here is the shift briefing for Demo Plant 01.",
    plan.actionable
      ? `CNC-04 needs attention. The front spindle bearing shows impacts at its outer-race frequency, ${zText("en")} sigma above this machine's own baseline.`
      : "CNC-04 is running inside its own baseline.",
    plan.actionable ? `A planned repair costs ${rupees(d.planned.total, "en")}; a breakdown would cost about ${rupees(d.breakdown.total, "en")}. The recommended window is ${plan.slotShort}.` : "No repair is needed today.",
    `The compressor is loaded ${duty} percent of the time, using about ${kwh} units of electricity a day.`,
    ac > 0.2 ? `The rooftop array is producing ${ac.toFixed(1)} kilowatts right now.` : "The rooftop array is not producing at the moment.",
    plan.pending ? "One repair is waiting for your approval." : "Nothing is waiting for your approval.",
  ];
}
