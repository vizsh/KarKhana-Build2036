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
    hi: { title: "एक छोटा कारखाना, बिना जानकारी के", caption: { title: "डेमो प्लांट 01", body: "एक भारतीय ऑटो-पार्ट्स शॉप की छह मशीनें। उनमें से एक खराब होने लगी है, और अभी किसी को सुनाई नहीं देता।" }, narration: "यह है डेमो प्लांट 01, छह मशीनों वाली एक दुकान, जो ऑटो सप्लायर के लिए पार्ट्स बनाती है। हर मशीन पर तीन क्लिप-ऑन सेंसर लगे हैं: कंपन, करंट और तापमान के लिए। मशीन चार के स्पिंडल को देखिए। उसकी आगे वाली बेयरिंग में एक छोटी दरार है, और हर बार जब कोई बॉल उस पर से गुज़रती है, तो हाउसिंग बज उठती है। दुकान में किसी को सुनाई नहीं देता, पर कारखाना सुन लेता है।" },
    caption: { title: "Meet Demo Plant 01", body: "Six machines in an Indian auto-component shop. One of them is starting to fail, and nobody can hear it yet." },
    narration: "This is Demo Plant 01, a six-machine shop that makes parts for an auto supplier. Each machine carries three clip-on sensors: one for vibration, one for current, and one for temperature. Watch the spindle of machine four. Its front bearing has a small crack, and every time a ball rolls over it, the housing rings. The shop can't hear it, but Karkhana can.",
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
    hi: { title: "छह मशीनें। एक खराब हो रही है।", caption: { title: "लाइव प्लांट", body: "रंगीन घेरे, बीकन और हीट मैप बताते हैं कि ध्यान कहाँ चाहिए।" }, narration: "प्लांट फ़्लोर पर हर मशीन अपनी सेहत ख़ुद बताती है। हीट मैप दिखाता है कि दिक्कत कहाँ बढ़ रही है, और एक मशीन, सी एन सी ज़ीरो फ़ोर, ने अपना इंस्पेक्शन टैग ख़ुद लगा दिया है। चलिए, उसे खोलते हैं।" },
    caption: { title: "The plant, live", body: "Status halos, beacons and a heat map show where attention is needed. The camera flies down the aisle." },
    narration: "On the plant floor, every machine reports its own health. The heat map shows where trouble is building, and one machine, CNC zero four, has raised its own inspection tag. Let's open it.",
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
    hi: { title: "मशीन के अंदर", caption: { title: "डिजिटल ट्विन खराबी को दोहराता है", body: "एनक्लोज़र को एक्स-रे में देखिए। आगे की बेयरिंग सामान्य से बिगड़ती हुई फॉल्ट तक जाती है।" }, narration: "यह मशीन का डिजिटल ट्विन है। कवर को एक्स-रे में देखने पर आगे की स्पिंडल बेयरिंग दिखती है। खराबी को दोबारा चलाने पर वह ठीक हालत से बिगड़ते हुए पूरी खराबी तक पहुँचती है, और सबूत ठीक उसी हिस्से पर चमकता है जो खराब हो रहा है।" },
    caption: { title: "The digital twin replays the failure", body: "X-ray the enclosure. Watch the front bearing go from healthy, to degrading, to fault, with the engine's own readings." },
    narration: "This is the machine's digital twin. With the cover in x-ray, you can see the front spindle bearing. As the fault replays, it moves from healthy, to degrading, to a full fault, and the evidence lights up on the exact part that is failing.",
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
    hi: { title: "सुनिए। बढ़ते हुए देखिए।", caption: { title: "स्टेथोस्कोप व्यू", body: "कंपन को आवाज़ में बदला गया है: यह भनभनाहट ही खराबी है। नीचे, तीस दिनों के स्पेक्ट्रम एक उभार बनाते हैं।" }, narration: "यह रही उस खराबी की आवाज़। कारखाना कंपन को आवाज़ में बदल देता है, जैसे मिस्त्री स्टेथोस्कोप से सुनते हैं। यह हल्की, लगातार खटखट ही वह दरार है। नीचे, तीस दिनों के स्पेक्ट्रम में खराबी की फ़्रीक्वेंसी हर दिन बढ़ती दिखती है।" },
    caption: { title: "The stethoscope view", body: "The demodulated vibration, played as sound: the buzz is the spall. Below it, thirty days of spectra rise into a ridge." },
    narration: "Here is what that fault sounds like. Karkhana turns the vibration into sound, the way a technician listens with a stethoscope. That faint, regular knock is the crack. Below it, thirty days of spectra show the fault frequency rising, day after day.",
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
    hi: { title: "निदान, समझाकर", caption: { title: "सबूत, कोई ब्लैक बॉक्स नहीं", body: "क्या हुआ, सबूत, खराबी कहाँ है, यही खराबी क्यों, खर्च कितना, और क्या करना है।" }, narration: "निदान ख़ुद समझाता है, एक-एक कदम में: क्या हुआ, इसी मशीन की सामान्य हालत के मुक़ाबले सबूत, खराबी कहाँ है, यही खराबी क्यों है, कितना खर्च होगा, और आगे क्या करना है।" },
    caption: { title: "Evidence, not a black box", body: "What happened, the evidence, where it is, why this fault and not another, what it costs, and what to do." },
    narration: "The diagnosis explains itself, step by step: what happened, the evidence measured against this machine's own healthy baseline, where the fault is, why it's this fault and not another, what it will cost, and what to do next.",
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
    hi: { title: "अभी मरम्मत, या टूटने का इंतज़ार?", caption: { title: "रुपयों में हिसाब", body: "रविवार को योजना से मरम्मत बनाम काम के दिन मशीन टूटना। ब्रेकडाउन के घंटे बढ़ाइए और फ़र्क बढ़ता जाता है।" }, narration: "अब फ़ैसला, रुपयों में। रविवार की तय छुट्टी में बेयरिंग बदलने का खर्च है लगभग चौबीस हज़ार रुपये। टूटने तक इंतज़ार करें, तो रुकी हुई मशीन, जल्दी मँगाए पार्ट्स, आपातकालीन मज़दूरी और छूटी डिलीवरी मिलाकर खर्च डेढ़ लाख से ज़्यादा हो जाता है।" },
    caption: { title: "The money, in rupees", body: "A planned Sunday repair against a breakdown on a working day. Drag the breakdown hours and the gap widens." },
    narration: "Now the decision, in rupees. Repairing the bearing in a planned Sunday window costs about twenty-four thousand rupees. Waiting until it breaks costs over one and a half lakh, once you count the downtime, express parts, emergency labour and a missed delivery. Drag the downtime up, and the gap only grows.",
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
    hi: { title: "मालिक की मंज़ूरी", caption: { title: "फ़ोन पर मंज़ूरी, हिंदी या अंग्रेज़ी में", body: "मालिक टैग का हिस्सा फाड़ता है। मंज़ूरी हर डिवाइस पर पहुँचती है। बिना मंज़ूरी कुछ भी ऑर्डर नहीं होता।" }, narration: "मालिक को यह फ़ैसला अपने फ़ोन पर, हिंदी या अंग्रेज़ी में मिलता है। टैग पर एक टैप से मरम्मत मंज़ूर हो जाती है, और दुकान की हर स्क्रीन अपडेट हो जाती है। मालिक की हाँ के बिना न कुछ ख़रीदा जाता है, न कोई मशीन रोकी जाती है।" },
    caption: { title: "Approval on a phone, in Hindi or English", body: "The owner tears the stub. The approval reaches the desk on every device. Nothing is ever ordered without it." },
    narration: "The owner gets the decision on their phone, in Hindi or English. One tap on the tag approves the repair, and every screen in the shop updates. Nothing is ever ordered, and no machine is stopped, without the owner saying yes.",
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
    hi: { title: "मेंटेनेंस से आगे", caption: { title: "उसी क्लैंप से OEE", body: "हर मशीन की उपलब्धता, रफ़्तार और गुणवत्ता, सिर्फ़ करंट से। पूरा दिन दोबारा देखिए।" }, narration: "वही करंट क्लैंप उत्पादकता भी मापता है। सिर्फ़ मोटर के करंट से कारखाना पता लगा लेता है कि हर मशीन कब कटिंग कर रही थी, कब खाली चल रही थी और कब बंद थी, और उससे ओ ई ई निकालता है। यह रहा पूरा दिन, दोबारा।" },
    caption: { title: "OEE from the same clamp", body: "Availability, speed and quality for every machine, worked out from current alone. Replay the whole day." },
    narration: "The same current clamp also measures productivity. From the motor current alone, Karkhana works out when each machine was cutting, idling, or stopped, and turns that into OEE. Here is the whole day, replayed.",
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
    hi: { title: "बिल घटाइए", caption: { title: "डिमांड गार्ड", body: "बिल महीने के सबसे ऊँचे पंद्रह मिनट पर लगता है। ब्रेक के बाद मशीनें थोड़ा रुककर चालू करें, तो पीक गिर जाता है।" }, narration: "यह बिजली का बिल भी घटाता है। औद्योगिक बिल महीने के सबसे ऊँचे पंद्रह मिनट की माँग पर लगता है। लंच के बाद सारी मशीनें एक साथ चालू हों, तो यह पीक उछल जाता है। मशीनों को कुछ मिनट के अंतर से चालू करें, तो बिल वाला पीक गिर जाता है।" },
    caption: { title: "The demand guard", body: "The bill charges for the highest fifteen minutes of the month. Stagger the restarts after a break and the peak falls." },
    narration: "It also cuts the electricity bill. Industrial tariffs charge for the highest fifteen minutes of demand in the month. When every machine restarts together after lunch, that peak jumps. Stagger the restarts by a few minutes, and the billed peak falls.",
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
    hi: { title: "असली डिवाइस, असली API", caption: { title: "असली सेंसर जोड़िए", body: "कोई भी लॉगर या ESP32 प्लांट API पर डेटा भेज सकता है। सर्वर वही सिग्नल प्रोसेसिंग चलाकर नतीजा सहेजता है।" }, narration: "यह सिर्फ़ सिमुलेशन नहीं है। कोई भी डेटा लॉगर, या सस्ता ई एस पी बत्तीस बोर्ड, असली सेंसर डेटा प्लांट के ए पी आई पर भेज सकता है। सर्वर वही सिग्नल प्रोसेसिंग चलाता है, और नतीजा एक सेकंड में यहाँ दिखता है।" },
    caption: { title: "Plug in a real sensor", body: "Any logger or ESP32 can post a packet to the plant API. The server runs the same signal processing and stores the result." },
    narration: "This isn't just a simulation. Any data logger, or a low-cost ESP32 board, can send real sensor data to the plant's API. The server runs the same signal processing you've just seen, and the result appears here within a second.",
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
    hi: { title: "भरोसा जिसे जाँचा जा सके", caption: { title: "ऐसा रिकॉर्ड जिसे बैंक जाँच सकें", body: "मालिक तय करता है कि क्या साझा करना है। रिकॉर्ड पर एक फ़िंगरप्रिंट लगता है, और कोई भी बदलाव पकड़ा जाता है।" }, narration: "और आख़िर में, भरोसा। मालिक तय करता है कि बैंक या ख़रीदार के साथ क्या साझा करना है, और रिकॉर्ड पर एक डिजिटल फ़िंगरप्रिंट लगता है। अगर कोई एक भी आँकड़ा बदले, तो जाँच फ़ेल हो जाती है।" },
    caption: { title: "A record lenders can verify", body: "The owner chooses what to share. The record is sealed with a fingerprint, and any edit is caught." },
    narration: "Finally, trust. The owner chooses what to share with a bank or a buyer, and the record is sealed with a digital fingerprint. If anyone changes a single number, the check fails.",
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
    hi: { title: "पहले और बाद", caption: { title: "कारखाना के साथ और बिना एक महीना", body: "वही दुकान, वही मशीनें। हर आँकड़ा उन्हीं इंजनों से आता है जो आपने अभी देखे।" }, narration: "यह रहा नतीजा: वही दुकान, वही मशीनें, एक महीना, एक बार कारखाना के बिना और एक बार उसके साथ। इस पेज का हर आँकड़ा उन्हीं इंजनों से आता है, जो आपने अभी देखे।" },
    caption: { title: "One month, with and without Karkhana", body: "Same shop, same machines. Every number comes from the engines you just watched." },
    narration: "Here is the result: the same shop and the same machines over one month, once without Karkhana and once with it. Every number on this page comes from the engines you have just watched.",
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
  narrate: true,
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
