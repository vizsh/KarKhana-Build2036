/*
  Extract machine fields from OCR text of a nameplate. Regex-based and conservative:
  a field is only filled when a clear pattern is found; everything is shown for confirmation.
*/
export type Extracted = { field: string; value: string; evidence: string }[];

export function extractNameplate(text: string): Extracted {
  const t = text.replace(/\r/g, "");
  const out: Extracted = [];
  const grab = (field: string, re: RegExp, fmt: (m: RegExpMatchArray) => string = (m) => m[1]) => {
    const m = t.match(re);
    if (m) out.push({ field, value: fmt(m).trim(), evidence: m[0].trim() });
  };
  grab("ratedKW", /(\d+(?:[.,]\d+)?)\s*k\s*W\b/i, (m) => m[1].replace(",", "."));
  if (!out.some((o) => o.field === "ratedKW")) grab("ratedKW", /(\d+(?:[.,]\d+)?)\s*(?:HP|hp)\b/, (m) => (Number(m[1].replace(",", ".")) * 0.7457).toFixed(2));
  grab("rpm", /(\d{3,5})\s*(?:r\.?\s*p\.?\s*m|rpm|min-?1|1\/min)/i);
  grab("voltage", /(\d{3})\s*(?:V|volts?)\b/i);
  grab("current", /(\d+(?:[.,]\d+)?)\s*A\b/);
  grab("frequency", /(50|60)\s*Hz/i);
  grab("serial", /(?:S\.?\s*No\.?|Sr\.?\s*No\.?|Serial(?:\s*No\.?)?|SN)\s*[:#]?\s*([A-Z0-9-]{4,})/i, (m) => m[1]);
  grab("model", /(?:Model|Type)\s*[:#]?\s*([A-Z0-9][A-Z0-9 ./-]{2,20})/i);
  grab("year", /\b(19[89]\d|20[0-3]\d)\b/);
  return out;
}
