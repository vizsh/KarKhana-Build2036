import { create } from "zustand";

/*
  The autopilot film: a story that drives the real app. Each chapter has a route, a caption,
  a narration line and steps. Steps address controls by their accessible name, the same way a
  screen reader or a test would, so the film keeps working as long as the UI is accessible.
*/

export type Step =
  | { t: "go"; path: string }
  | { t: "wait"; ms: number }
  | { t: "click"; name: string | RegExp; optional?: boolean; within?: string }
  | { t: "scrollTo"; selector: string }
  | { t: "scrollBy"; vh: number; ms: number }
  | { t: "range"; label: string; value: number }
  | { t: "caption"; title: string; body: string; hi?: { title: string; body: string } }
  | { t: "call"; fn: "degraded" | "owner" };

export type Chapter = {
  id: string;
  title: string;
  caption: { title: string; body: string };
  narration: string;
  /** Hindi track: chapter title, caption and narration */
  hi: { title: string; caption: { title: string; body: string }; narration: string };
  steps: Step[];
};

export const FILM: Chapter[] = [
  {
    id: "plant",
    title: "A small factory, running blind",
    hi: { title: "एक छोटा कारखाना, बिना जानकारी के", caption: { title: "डेमो प्लांट 01", body: "एक भारतीय ऑटो-पार्ट्स शॉप की छह मशीनें। उनमें से एक खराब होने लगी है, और अभी किसी को सुनाई नहीं देता।" }, narration: "डेमो प्लांट 01। एक भारतीय ऑटो-पार्ट्स शॉप की छह मशीनें। उनमें से एक खराब होने लगी है, और अभी किसी को सुनाई नहीं देता।" },
    caption: { title: "Meet Demo Plant 01", body: "Six machines in an Indian auto-component shop. One of them is starting to fail, and nobody can hear it yet." },
    narration: "Meet Demo Plant 01. Six machines in an Indian auto-component shop. One of them is starting to fail, and nobody can hear it yet.",
    steps: [
      { t: "call", fn: "degraded" },
      { t: "go", path: "/" },
      { t: "wait", ms: 2500 },
      { t: "scrollBy", vh: 1.1, ms: 5000 },
      { t: "caption", title: "Three clip-on sensors", body: "An accelerometer, a current clamp and a thermocouple. No PLC, no rewiring.", hi: { title: "तीन क्लिप-ऑन सेंसर", body: "एक एक्सेलेरोमीटर, एक करंट क्लैंप और एक थर्मोकपल। न PLC, न नई वायरिंग।" } },
      { t: "scrollBy", vh: 1.3, ms: 6000 },
      { t: "caption", title: "The outer race is spalling", body: "Every ball that crosses the spall rings the housing at 795 hertz. The engine hears it far above this machine's own baseline.", hi: { title: "बेयरिंग की बाहरी रेस घिस रही है", body: "हर बॉल जब उस खराबी से गुज़रती है, तो हाउसिंग 795 हर्ट्ज़ पर बजती है। इंजन इसे इस मशीन की सामान्य स्थिति से कहीं ऊपर पकड़ लेता है।" } },
      { t: "scrollBy", vh: 1.1, ms: 5000 },
    ],
  },
  {
    id: "floor",
    title: "Six machines. One is failing.",
    hi: { title: "छह मशीनें। एक खराब हो रही है।", caption: { title: "लाइव प्लांट", body: "रंगीन घेरे, बीकन और हीट मैप बताते हैं कि ध्यान कहाँ चाहिए।" }, narration: "लाइव प्लांट। रंगीन घेरे, बीकन और हीट मैप बताते हैं कि ध्यान कहाँ चाहिए।" },
    caption: { title: "The plant, live", body: "Status halos, beacons and a heat map show where attention is needed. The camera flies down the aisle." },
    narration: "Here is the plant, live. Status halos and beacons show where attention is needed.",
    steps: [
      { t: "go", path: "/floor" },
      { t: "wait", ms: 4500 },
      { t: "click", name: "Heat map" },
      { t: "wait", ms: 2500 },
      { t: "click", name: /^CNC-04, / },
      { t: "wait", ms: 4000 },
    ],
  },
  {
    id: "twin",
    title: "Inside the machine",
    hi: { title: "मशीन के अंदर", caption: { title: "डिजिटल ट्विन खराबी को दोहराता है", body: "एनक्लोज़र को एक्स-रे में देखिए। आगे की बेयरिंग सामान्य से बिगड़ती हुई फॉल्ट तक जाती है।" }, narration: "डिजिटल ट्विन खराबी को दोहराता है। एनक्लोज़र को एक्स-रे में देखिए। आगे की बेयरिंग सामान्य से बिगड़ती हुई फॉल्ट तक जाती है।" },
    caption: { title: "The digital twin replays the failure", body: "X-ray the enclosure. Watch the front bearing go from healthy, to degrading, to fault, with the engine's own readings." },
    narration: "The digital twin replays the failure. The front bearing goes from healthy, to degrading, to fault.",
    steps: [
      { t: "go", path: "/twins/cnc-04?scenario=bearing-spall" },
      { t: "wait", ms: 4000 },
      { t: "click", name: "X-ray" },
      { t: "wait", ms: 1500 },
      { t: "click", name: "Pause the scenario", optional: true },
      { t: "click", name: "Degrading" },
      { t: "wait", ms: 3500 },
      { t: "click", name: "Fault" },
      { t: "wait", ms: 4500 },
    ],
  },
  {
    id: "hear",
    title: "Hear it. See it grow.",
    hi: { title: "सुनिए। बढ़ते हुए देखिए।", caption: { title: "स्टेथोस्कोप व्यू", body: "कंपन को आवाज़ में बदला गया है: यह भनभनाहट ही खराबी है। नीचे, तीस दिनों के स्पेक्ट्रम एक उभार बनाते हैं।" }, narration: "स्टेथोस्कोप व्यू। कंपन को आवाज़ में बदला गया है: यह भनभनाहट ही खराबी है। नीचे, तीस दिनों के स्पेक्ट्रम एक उभार बनाते हैं।" },
    caption: { title: "The stethoscope view", body: "The demodulated vibration, played as sound: the buzz is the spall. Below it, thirty days of spectra rise into a ridge." },
    narration: "This is what a technician hears through a stethoscope. The buzz is the spall.",
    steps: [
      { t: "go", path: "/signals" },
      { t: "wait", ms: 3000 },
      { t: "click", name: "Stethoscope", optional: true },
      { t: "wait", ms: 3500 },
      { t: "click", name: "Stethoscope", optional: true },
      { t: "scrollTo", selector: "figure:has(canvas)" },
      { t: "wait", ms: 5000 },
    ],
  },
  {
    id: "diagnosis",
    title: "The diagnosis, explained",
    hi: { title: "निदान, समझाकर", caption: { title: "सबूत, कोई ब्लैक बॉक्स नहीं", body: "क्या हुआ, सबूत, खराबी कहाँ है, यही खराबी क्यों, खर्च कितना, और क्या करना है।" }, narration: "सबूत, कोई ब्लैक बॉक्स नहीं। क्या हुआ, सबूत, खराबी कहाँ है, यही खराबी क्यों, खर्च कितना, और क्या करना है।" },
    caption: { title: "Evidence, not a black box", body: "What happened, the evidence, where it is, why this fault and not another, what it costs, and what to do." },
    narration: "The diagnosis explains itself. What happened, the evidence, why this fault, and what to do.",
    steps: [
      { t: "go", path: "/diagnosis" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Walk me through it" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Next" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Next" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Next" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Next" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Next" },
      { t: "wait", ms: 3000 },
      { t: "click", name: "Done" },
    ],
  },
  {
    id: "money",
    title: "Repair now, or wait?",
    hi: { title: "अभी मरम्मत, या टूटने का इंतज़ार?", caption: { title: "रुपयों में हिसाब", body: "रविवार को योजना से मरम्मत बनाम काम के दिन मशीन टूटना। ब्रेकडाउन के घंटे बढ़ाइए और फ़र्क बढ़ता जाता है।" }, narration: "रुपयों में हिसाब। रविवार को योजना से मरम्मत बनाम काम के दिन मशीन टूटना। ब्रेकडाउन के घंटे बढ़ाइए और फ़र्क बढ़ता जाता है।" },
    caption: { title: "The money, in rupees", body: "A planned Sunday repair against a breakdown on a working day. Drag the breakdown hours and the gap widens." },
    narration: "Planned repair, or breakdown? The answer is in rupees.",
    steps: [
      { t: "go", path: "/maintenance" },
      { t: "wait", ms: 2500 },
      { t: "range", label: "Unplanned downtime", value: 60 },
      { t: "wait", ms: 2500 },
      { t: "range", label: "Unplanned downtime", value: 30 },
      { t: "wait", ms: 2000 },
    ],
  },
  {
    id: "owner",
    title: "The owner says yes",
    hi: { title: "मालिक की मंज़ूरी", caption: { title: "फ़ोन पर मंज़ूरी, हिंदी या अंग्रेज़ी में", body: "मालिक टैग का हिस्सा फाड़ता है। मंज़ूरी हर डिवाइस पर पहुँचती है। बिना मंज़ूरी कुछ भी ऑर्डर नहीं होता।" }, narration: "फ़ोन पर मंज़ूरी, हिंदी या अंग्रेज़ी में। मालिक टैग का हिस्सा फाड़ता है। मंज़ूरी हर डिवाइस पर पहुँचती है। बिना मंज़ूरी कुछ भी ऑर्डर नहीं होता।" },
    caption: { title: "Approval on a phone, in Hindi or English", body: "The owner tears the stub. The approval reaches the desk on every device. Nothing is ever ordered without it." },
    narration: "The owner approves on a phone. Nothing is ever ordered without that.",
    steps: [
      { t: "call", fn: "owner" },
      { t: "go", path: "/owner" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "हिं" },
      { t: "wait", ms: 2000 },
      { t: "click", name: /^मंज़ूर करें/, optional: true },
      { t: "wait", ms: 3000 },
    ],
  },
  {
    id: "oee",
    title: "More than maintenance",
    hi: { title: "मेंटेनेंस से आगे", caption: { title: "उसी क्लैंप से OEE", body: "हर मशीन की उपलब्धता, रफ़्तार और गुणवत्ता, सिर्फ़ करंट से। पूरा दिन दोबारा देखिए।" }, narration: "उसी क्लैंप से OEE। हर मशीन की उपलब्धता, रफ़्तार और गुणवत्ता, सिर्फ़ करंट से। पूरा दिन दोबारा देखिए।" },
    caption: { title: "OEE from the same clamp", body: "Availability, speed and quality for every machine, worked out from current alone. Replay the whole day." },
    narration: "The same clamp measures productivity. Here is the whole day, replayed.",
    steps: [
      { t: "go", path: "/oee" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Replay the day" },
      { t: "wait", ms: 6000 },
    ],
  },
  {
    id: "demand",
    title: "Cut the bill",
    hi: { title: "बिल घटाइए", caption: { title: "डिमांड गार्ड", body: "बिल महीने के सबसे ऊँचे पंद्रह मिनट पर लगता है। ब्रेक के बाद मशीनें थोड़ा रुककर चालू करें, तो पीक गिर जाता है।" }, narration: "डिमांड गार्ड। बिल महीने के सबसे ऊँचे पंद्रह मिनट पर लगता है। ब्रेक के बाद मशीनें थोड़ा रुककर चालू करें, तो पीक गिर जाता है।" },
    caption: { title: "The demand guard", body: "The bill charges for the highest fifteen minutes of the month. Stagger the restarts after a break and the peak falls." },
    narration: "Stagger the restarts after a break, and the billed peak falls.",
    steps: [
      { t: "go", path: "/energy" },
      { t: "wait", ms: 2500 },
      { t: "scrollTo", selector: "#dg-h" },
      { t: "range", label: "Stagger between machine restarts", value: 0 },
      { t: "wait", ms: 2000 },
      { t: "range", label: "Stagger between machine restarts", value: 6 },
      { t: "wait", ms: 3000 },
    ],
  },
  {
    id: "live",
    title: "Real devices, real API",
    hi: { title: "असली डिवाइस, असली API", caption: { title: "असली सेंसर जोड़िए", body: "कोई भी लॉगर या ESP32 प्लांट API पर डेटा भेज सकता है। सर्वर वही सिग्नल प्रोसेसिंग चलाकर नतीजा सहेजता है।" }, narration: "कोई भी लॉगर या ESP32 प्लांट API पर डेटा भेज सकता है।" },
    caption: { title: "Plug in a real sensor", body: "Any logger or ESP32 can post a packet to the plant API. The server runs the same signal processing and stores the result." },
    narration: "Any logger or ESP32 can post to the plant API. The server runs the same signal processing.",
    steps: [
      { t: "go", path: "/live" },
      { t: "wait", ms: 3000 },
      { t: "click", name: "Send a test packet" },
      { t: "wait", ms: 4500 },
    ],
  },
  {
    id: "record",
    title: "Trust you can check",
    hi: { title: "भरोसा जिसे जाँचा जा सके", caption: { title: "ऐसा रिकॉर्ड जिसे बैंक जाँच सकें", body: "मालिक तय करता है कि क्या साझा करना है। रिकॉर्ड पर एक फ़िंगरप्रिंट लगता है, और कोई भी बदलाव पकड़ा जाता है।" }, narration: "मालिक तय करता है कि क्या साझा करना है। कोई भी बदलाव पकड़ा जाता है।" },
    caption: { title: "A record lenders can verify", body: "The owner chooses what to share. The record is sealed with a fingerprint, and any edit is caught." },
    narration: "The owner chooses what to share with a lender. The record is sealed, and any edit is caught.",
    steps: [
      { t: "go", path: "/record" },
      { t: "wait", ms: 2500 },
      { t: "scrollBy", vh: 0.5, ms: 2500 },
      { t: "wait", ms: 3000 },
    ],
  },
  {
    id: "story",
    title: "Before and after",
    hi: { title: "पहले और बाद", caption: { title: "कारखाना के साथ और बिना एक महीना", body: "वही दुकान, वही मशीनें। हर आँकड़ा उन्हीं इंजनों से आता है जो आपने अभी देखे।" }, narration: "कारखाना के साथ और बिना एक महीना। वही दुकान, वही मशीनें। हर आँकड़ा उन्हीं इंजनों से आता है जो आपने अभी देखे।" },
    caption: { title: "One month, with and without Karkhana", body: "Same shop, same machines. Every number comes from the engines you just watched." },
    narration: "Same shop. Same machines. Here is one month, with and without Karkhana.",
    steps: [
      { t: "go", path: "/story" },
      { t: "wait", ms: 15500 },
    ],
  },
];

export type TourId = "full" | "owner" | "supervisor" | "evaluator";
export const TOURS: Record<TourId, { label: string; who: string; minutes: string; chapters: string[] }> = {
  full: { label: "The full story", who: "Everything, from a failing bearing to rupees saved", minutes: "4 min", chapters: ["plant", "floor", "twin", "hear", "diagnosis", "money", "owner", "oee", "demand", "story"] },
  owner: { label: "For the owner", who: "Money, approval on a phone, and savings", minutes: "90 s", chapters: ["floor", "money", "owner", "demand", "story"] },
  supervisor: { label: "For the supervisor", who: "Evidence, the twin and productivity", minutes: "2 min", chapters: ["floor", "twin", "hear", "diagnosis", "oee"] },
  evaluator: { label: "For evaluators", who: "How it works, and why to trust it", minutes: "2 min", chapters: ["plant", "twin", "hear", "live", "record", "story"] },
};
export const chaptersOf = (tour: TourId) => TOURS[tour].chapters.map((id) => FILM.find((c) => c.id === id)).filter((c): c is Chapter => !!c);

export type Lang = "en" | "hi";
type StartOpts = { tour?: TourId; chapter?: number; lang?: Lang; loop?: boolean };
type DemoState = {
  running: boolean;
  paused: boolean;
  chapter: number;
  narrate: boolean;
  tour: TourId;
  lang: Lang;
  loop: boolean;
  start: (o?: StartOpts) => void;
  stop: () => void;
  setPaused: (v: boolean) => void;
  setChapter: (i: number) => void;
  setNarrate: (v: boolean) => void;
  setLang: (l: Lang) => void;
};

export const useDemo = create<DemoState>((set) => ({
  running: false,
  paused: false,
  chapter: 0,
  narrate: false,
  tour: "full",
  lang: "en",
  loop: false,
  start: (o) => set((st) => ({ running: true, paused: false, chapter: o?.chapter ?? 0, tour: o?.tour ?? "full", lang: o?.lang ?? st.lang, loop: o?.loop ?? false })),
  stop: () => set({ running: false, paused: false }),
  setPaused: (paused) => set({ paused }),
  setChapter: (chapter) => set({ chapter }),
  setNarrate: (narrate) => set({ narrate }),
  setLang: (lang) => set({ lang }),
}));

export const startDemo = (o?: StartOpts) => useDemo.getState().start(o);

/** Shareable link that opens the film at a chapter of a tour. */
export function chapterLink(origin: string, tour: TourId, chapter: number, lang: Lang) {
  const q = new URLSearchParams({ autoplay: "1", tour, chapter: String(chapter) });
  if (lang === "hi") q.set("lang", "hi");
  return `${origin}/?${q}`;
}
