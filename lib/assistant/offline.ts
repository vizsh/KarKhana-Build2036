/*
  Offline answers for "Ask your plant": a keyword matcher over the engine facts, used when the
  server has no model credentials or the model is unavailable. It never invents anything: it picks
  the relevant facts and quotes them, with their ids, in English or Hindi.
*/

type Fact = { id: string; text: string; href: string };

const INTENTS: { keys: RegExp; pick: (f: Fact[]) => Fact[]; en: string; hi: string }[] = [
  {
    keys: /why|orange|attention|tag|wrong|problem|fault|क्यों|खराब|दिक्कत|समस्या|टैग/i,
    pick: (f) => f.filter((x) => /tag|hypothesis|Evidence for/.test(x.text)).slice(0, 4),
    en: "Here is why the machine is flagged:",
    hi: "मशीन पर टैग इसलिए लगा है:",
  },
  {
    keys: /cost|wait|money|rupee|price|cheap|saving|breakdown|₹|कितना|खर्च|पैसा|रुपये|इंतज़ार|बचत/i,
    pick: (f) => f.filter((x) => /Repair decision|Sensitivity/.test(x.text)),
    en: "What waiting would cost, from the decision engine:",
    hi: "इंतज़ार करने की कीमत, डिसीज़न इंजन के अनुसार:",
  },
  {
    keys: /do|next|fix|repair|check|step|should|क्या करें|अगला|ठीक|मरम्मत|जाँच/i,
    pick: (f) => f.filter((x) => /next check|planned window|work order|Alternatives/.test(x.text)),
    en: "What to do next:",
    hi: "आगे क्या करना है:",
  },
  {
    keys: /when|how long|days|fail|time|urgent|कब|कितने दिन|जल्दी/i,
    pick: (f) => f.filter((x) => /time-to-alarm|wear trend|planned window/.test(x.text)),
    en: "On timing:",
    hi: "समय के बारे में:",
  },
  {
    keys: /oee|productiv|output|loss|efficien|उत्पादन|ओईई|नुकसान/i,
    pick: (f) => f.filter((x) => /OEE/.test(x.text)),
    en: "Productivity from the current clamps:",
    hi: "करंट क्लैंप से उत्पादकता:",
  },
  {
    keys: /energy|bill|power|kva|demand|leak|electric|बिजली|बिल|लीक/i,
    pick: (f) => f.filter((x) => /peak demand|Energy opportunities/.test(x.text)),
    en: "On the energy bill:",
    hi: "बिजली के बिल के बारे में:",
  },
  {
    keys: /machine|floor|other|all|which|मशीनें|कौन/i,
    pick: (f) => f.filter((x) => /Machines on the floor|currently carries/.test(x.text)),
    en: "Across the floor:",
    hi: "पूरे फ़्लोर पर:",
  },
];

export function answerOffline(question: string, facts: Fact[]) {
  const hi = /[ऀ-ॿ]/.test(question);
  const hits = INTENTS.filter((i) => i.keys.test(question));
  const chosen = (hits.length ? hits : INTENTS.slice(0, 2)).slice(0, 2);
  const lines: string[] = [];
  const cited: string[] = [];
  for (const i of chosen) {
    const fs = i.pick(facts);
    if (!fs.length) continue;
    lines.push(hi ? i.hi : i.en);
    for (const f of fs) {
      lines.push(`• ${f.text} [${f.id}]`);
      if (!cited.includes(f.id)) cited.push(f.id);
    }
  }
  if (!lines.length) lines.push(hi ? "इस सवाल का जवाब इंजन के तथ्यों में नहीं है। डायग्नोसिस या रिपेयर पेज देखें।" : "The engine's facts do not answer that. Try the diagnosis or repair pages.");
  lines.push(hi ? "मंज़ूरी केवल मालिक देते हैं, रिपेयर पेज या WhatsApp पर।" : "Only the owner approves, on the repair screen or WhatsApp.");
  return { answer: lines.join("\n"), cited };
}
