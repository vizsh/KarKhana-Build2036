/*
  The glossary behind the Learn centre and the assistant. Every formula is the one the engine uses
  (lib/engine/*), and every worked example uses the engine's own numbers for Demo Plant 01.
  `tex` is KaTeX; `aka` holds synonyms (including Hindi and Hinglish) the assistant matches on.
*/

export type Term = {
  id: string;
  term: string;
  aka: string[];
  group: "Vibration" | "Diagnosis" | "Hardware" | "Productivity" | "Energy & carbon" | "Money" | "Trust";
  plain: string;
  why: string;
  tex?: string;
  example?: string;
  href: string;
};

export const GLOSSARY: Term[] = [
  {
    id: "bpfo", term: "BPFO (ball pass frequency, outer race)", aka: ["bpfo", "ball pass frequency", "outer race frequency", "defect frequency", "fault frequency", "795"],
    group: "Vibration",
    plain: "How many times per second the rolling balls pass one spot on the bearing's outer ring. A crack on that ring is hit exactly this often.",
    why: "If the vibration has a repeating knock at BPFO, the outer race is the damaged part. It is the fingerprint the engine looks for.",
    tex: String.raw`\text{BPFO} = \frac{n}{2}\, f_r \left(1 - \frac{d}{D}\cos\alpha\right)`,
    example: "CNC-04 spindle: n = 18 balls, d = 11.1 mm, D = 92 mm, α = 15°, 6,000 rpm (f_r = 100 Hz) → 9 × 100 × (1 − 0.1165) = 795 Hz. The CWRU 6205 test bearing at 1,797 rpm gives 107.4 Hz.",
    href: "/learn#math",
  },
  {
    id: "bpfi", term: "BPFI (ball pass frequency, inner race)", aka: ["bpfi", "inner race frequency", "inner race"],
    group: "Vibration",
    plain: "The same idea for the inner ring, which turns with the shaft, so the balls pass a point on it a little more often.",
    why: "A knock at BPFI points to the inner race instead; the server reports both for device data.",
    tex: String.raw`\text{BPFI} = \frac{n}{2}\, f_r \left(1 + \frac{d}{D}\cos\alpha\right)`,
    example: "CNC-04 spindle: 9 × 100 × (1 + 0.1165) ≈ 1,005 Hz.",
    href: "/signals",
  },
  {
    id: "spall", term: "Spall and outer race", aka: ["spall", "spalling", "outer race", "crack", "pitting", "bearing damage", "दरार", "बेयरिंग खराब"],
    group: "Vibration",
    plain: "A bearing has an inner ring, an outer ring (the outer race) and balls between them. A spall is a small flake of metal that breaks out of a ring's surface.",
    why: "A spall starts tiny and grows. Caught early it is a planned ₹18,000 part change; left alone the bearing seizes.",
    example: "Demo story: the front spindle bearing of CNC-04 has an outer-race spall.",
    href: "/twins/cnc-04",
  },
  {
    id: "envelope", term: "Envelope analysis (demodulation)", aka: ["envelope", "envelope analysis", "demodulation", "hilbert", "stethoscope"],
    group: "Vibration",
    plain: "Each time a ball hits the spall it makes the housing ring briefly at its own high frequency. Envelope analysis keeps that ringing band, traces the outline of the bursts, and measures how often they repeat.",
    why: "The impacts are tiny and hidden under cutting noise in an ordinary spectrum. The envelope pulls them out weeks before overall vibration changes.",
    tex: String.raw`e(t) = \left|\, x_{bp}(t) + i\,\mathcal{H}\{x_{bp}\}(t) \,\right|`,
    example: "CNC-04: band-pass 2.4–4.2 kHz (the housing resonance near 3.2 kHz), take the envelope, then the FFT of the envelope shows peaks at 1×, 2×, 3× BPFO.",
    href: "/signals",
  },
  {
    id: "fft", term: "FFT (fast Fourier transform)", aka: ["fft", "fourier", "spectrum", "frequency spectrum", "frequencies"],
    group: "Vibration",
    plain: "A way to split a signal into the frequencies it is made of, like separating a chord into its notes.",
    why: "Faults have their own frequencies (imbalance at 1× shaft speed, bearing defects at BPFO and BPFI), so the spectrum shows which part is speaking.",
    tex: String.raw`X_k = \sum_{n=0}^{N-1} x_n\, e^{-2\pi i k n / N}, \qquad \Delta f = \frac{f_s}{N}`,
    example: "16,384 samples at 12.8 kHz → a line every 12,800 / 16,384 = 0.78 Hz, in 1.28 s of data.",
    href: "/signals",
  },
  {
    id: "bandpass", term: "Band-pass filter", aka: ["band-pass", "bandpass", "filter"],
    group: "Vibration",
    plain: "A filter that keeps only frequencies inside a window and removes the rest.",
    why: "It isolates the housing's ringing band so the impacts stand out before the envelope is taken.",
    example: "129-tap FIR filter, 2.4 to 4.2 kHz, on CNC-04.",
    href: "/signals",
  },
  {
    id: "nyquist", term: "Sampling rate and Nyquist limit", aka: ["sampling", "sample rate", "nyquist", "hz", "khz", "sampling rate", "phone sensor"],
    group: "Hardware",
    plain: "How many readings per second a sensor takes. You can only see frequencies below half that rate.",
    why: "Bearing ringing sits at 2–5 kHz, so the accelerometer must sample at more than 10 kHz. A phone (100–500 Hz) can only see imbalance and looseness.",
    tex: String.raw`f_{max} = \frac{f_s}{2}`,
    example: "12.8 kHz sampling → visible up to 6.4 kHz. A 400 Hz phone → only up to 200 Hz.",
    href: "/learn#sensors",
  },
  {
    id: "rms", term: "RMS (root mean square)", aka: ["rms", "overall vibration", "vibration level", "g rms"],
    group: "Vibration",
    plain: "The overall energy of a vibration, one number for 'how much it shakes'. It is what a handheld vibration meter shows.",
    why: "RMS rises late. An early spall barely moves it, which is why the engine does not rely on it alone.",
    tex: String.raw`x_{rms} = \sqrt{\frac{1}{N}\sum_{n=1}^{N} x_n^2}`,
    example: "CNC-04 normal 0.062 g, degraded 0.307 g. At early wear (0.10) its z-score is only 1.6.",
    href: "/signals",
  },
  {
    id: "crest", term: "Crest factor", aka: ["crest factor", "peak to rms"],
    group: "Vibration",
    plain: "Peak divided by RMS: how spiky a signal is compared with its average size.",
    why: "Impacts make sharp peaks, so the crest factor rises early in bearing damage.",
    tex: String.raw`CF = \frac{|x|_{peak}}{x_{rms}}`,
    example: "A pure sine has CF = 1.41; a signal with impacts goes well above 3.",
    href: "/signals",
  },
  {
    id: "kurtosis", term: "Kurtosis", aka: ["kurtosis", "impulsiveness", "spikiness"],
    group: "Vibration",
    plain: "A measure of how much a signal is dominated by rare, sharp spikes.",
    why: "Smooth vibration has low kurtosis; repeated impacts from a spall push it up.",
    tex: String.raw`\kappa = \frac{\tfrac{1}{N}\sum (x_n-\mu)^4}{\sigma^4}`,
    example: "Sine = 1.5, random noise = 3. CNC-04: 1.96 healthy, 5.13 degraded.",
    href: "/diagnosis",
  },
  {
    id: "baseline", term: "Baseline", aka: ["baseline", "normal", "healthy reference", "usual", "learning week"],
    group: "Diagnosis",
    plain: "What this particular machine looks like when it is healthy, at the same speed, load and feed.",
    why: "Every machine is different. Comparing a machine with itself, not with a textbook limit, is what makes small changes visible.",
    example: "8 healthy windows per operating state. In a real shop: the first week after installation.",
    href: "/diagnosis",
  },
  {
    id: "robustz", term: "Robust z-score", aka: ["z-score", "z score", "robust z", "mad", "median absolute deviation", "how unusual", "standard deviations"],
    group: "Diagnosis",
    plain: "How unusual a reading is compared with the baseline, in 'typical spreads'. It uses the median and the median absolute deviation (MAD), so one odd reading cannot distort the baseline.",
    why: "A z above 3 counts as supporting evidence for a fault.",
    tex: String.raw`z = \frac{x - \operatorname{median}(b)}{1.4826 \cdot \operatorname{MAD}(b)}`,
    example: "Early wear: envelope at BPFO z = 17.4 (far outside normal), overall RMS z = 1.6 (looks normal).",
    href: "/learn#math",
  },
  {
    id: "strength", term: "Hypothesis strength", aka: ["strength", "confidence", "hypothesis", "probability", "score"],
    group: "Diagnosis",
    plain: "A 0-to-1 score of how strongly the evidence points to one fault. It is evidence strength, not a probability.",
    why: "It decides the tag. Four hypotheses compete: bearing, backlash, imbalance, and sensor or data problem.",
    tex: String.raw`s_{bearing} = 0.5\,\sigma(z_{env}) + 0.25\,\sigma(z_{kurt}) + 0.15\,\sigma(z_{rms}) + 0.1\,\sigma(z_{T}),\quad \sigma(z)=1-e^{-\max(0,z)/6}`,
    example: "Early wear: 0.5×0.945 + 0.25×0.451 + 0.15×0.234 + small temperature term ≈ 0.64 → INSPECT.",
    href: "/learn#math",
  },
  {
    id: "tag", term: "Inspection tag ladder", aka: ["tag", "ok", "inspect", "attention", "stop", "scheduled", "orange", "red", "status", "टैग"],
    group: "Diagnosis",
    plain: "The tag a machine hangs on itself, like the paper tags shops already use: OK, INSPECT, ATTENTION, STOP, and SCHEDULED once a repair is approved.",
    why: "Two thresholds avoid alert fatigue: INSPECT never pings the owner; ATTENTION sends a costed decision.",
    tex: String.raw`\text{tag}=\begin{cases}\text{OK} & s<0.40\\ \text{INSPECT} & 0.40\le s\le 0.72\\ \text{ATTENTION} & s>0.72\\ \text{STOP} & s>0.85 \wedge T>60^\circ\text{C}\end{cases}`,
    example: "Wear 0.10 → 0.64 INSPECT. Wear 0.15 → 0.81 ATTENTION.",
    href: "/floor",
  },
  {
    id: "backlash", term: "Backlash, ball screw and lost motion", aka: ["backlash", "ball screw", "lost motion", "play", "axis", "reversal"],
    group: "Diagnosis",
    plain: "A ball screw turns the motor's rotation into the table's straight movement. Backlash is the small gap that appears when its nut wears: the table does not move for a moment when direction reverses.",
    why: "Lost motion ruins dimensions on parts. The engine measures it at every reversal.",
    tex: String.raw`s_{backlash} = 0.6\,\sigma(z_{lost}) + 0.3\,\sigma(z_{knock}) + 0.1\,\sigma(z_{load})`,
    example: "CNC-04 X axis: 6 µm normal, 48 µm degraded; recovered exactly from the signals.",
    href: "/inspect",
  },
  {
    id: "prognosis", term: "Prognosis and time to alarm", aka: ["prognosis", "time to alarm", "remaining life", "rul", "how many days", "when will it fail", "कब"],
    group: "Diagnosis",
    plain: "An estimate of how many days remain before the wear trend crosses the end-of-wear level, with a range.",
    why: "It tells you whether the next planned window is early enough. It is labelled experimental: a trend fit, not a validated life model.",
    tex: String.raw`y(t) = a\,e^{bt} \;\text{or}\; a + b\,t^{c}, \qquad \text{used only if } R^2 \ge 0.6`,
    example: "No rising trend when healthy; a band of days when degraded.",
    href: "/diagnosis",
  },
  {
    id: "twin", term: "Digital twin", aka: ["digital twin", "twin", "3d", "x-ray", "model"],
    group: "Diagnosis",
    plain: "A 3D model of the machine whose parts are linked to live data, so evidence lights up the actual part.",
    why: "The owner and mistri see where the problem is, not just a number.",
    example: "4 twins (CNC-04, LATHE-05, COMP-06, PV-ROOF) with 13 failure scenarios.",
    href: "/twins/cnc-04",
  },
  {
    id: "iepe", term: "IEPE accelerometer", aka: ["accelerometer", "iepe", "icp", "piezo", "vibration sensor", "100 mv/g", "mems", "adxl"],
    group: "Hardware",
    plain: "A vibration sensor with a piezoelectric crystal: when shaken, the crystal produces a charge proportional to acceleration, and a built-in amplifier turns it into a voltage.",
    why: "It sees the kHz-range ringing of bearing impacts. Cheap MEMS boards like the ADXL345 (bandwidth under 2 kHz) cannot.",
    tex: String.raw`V_{out} = S \cdot a, \quad S = 100\ \text{mV/g}`,
    example: "0.3 g of vibration → 30 mV. Needs a constant-current supply (2–20 mA) from a conditioner.",
    href: "/learn#sensors",
  },
  {
    id: "ct", term: "Current clamp (current transformer)", aka: ["current clamp", "ct", "current transformer", "sct-013", "clamp", "current", "amps"],
    group: "Hardware",
    plain: "A split ring that clips around one wire. The wire's alternating current makes a magnetic field; the clamp's coil turns that into a small signal.",
    why: "No rewiring and no electrical contact. Current tells whether the machine is off, idle or cutting, its load, and its energy use.",
    tex: String.raw`I_s = \frac{I_p}{N}, \qquad V_{out} = I_s R_{burden}`,
    example: "SCT-013-030: 30 A in the wire → 1 V out. Clamp one phase only: around a whole cable the currents cancel.",
    href: "/learn#sensors",
  },
  {
    id: "thermocouple", term: "Thermocouple", aka: ["thermocouple", "k-type", "temperature", "seebeck", "max31855", "heat", "तापमान"],
    group: "Hardware",
    plain: "Two different metals joined at a tip. Heat at the tip produces a tiny voltage (the Seebeck effect).",
    why: "A failing bearing heats up. Temperature confirms severity and gates the STOP tag.",
    tex: String.raw`V \approx S_{K}\,(T_{hot} - T_{cold}),\quad S_K \approx 41\ \mu\text{V}/^\circ\text{C}`,
    example: "60 °C at the bearing, 30 °C at the board → about 1.23 mV. The MAX31855 measures its own (cold-junction) temperature and corrects for it.",
    href: "/learn#sensors",
  },
  {
    id: "esp32", term: "ESP32 edge node and ADC", aka: ["esp32", "edge", "gateway", "adc", "microcontroller", "wifi", "device", "logger"],
    group: "Hardware",
    plain: "A ₹499 microcontroller with Wi-Fi. Its analog-to-digital converter (ADC) turns sensor voltages into numbers and it posts windows of data to the plant API.",
    why: "It makes any old machine 'connected' without touching the controller.",
    tex: String.raw`\text{counts} = \frac{V_{in}}{3.3\,\text{V}} \times 4095`,
    example: "12-bit ADC, 0–3.3 V, ADC1 pins only while Wi-Fi is on. Firmware: firmware/esp32-karkhana.",
    href: "/learn#sensors",
  },
  {
    id: "oee", term: "OEE (overall equipment effectiveness)", aka: ["oee", "productivity", "efficiency", "availability", "performance", "quality", "उत्पादकता"],
    group: "Productivity",
    plain: "One number for how well a machine's planned time turned into good parts: availability × performance × quality.",
    why: "Every buyer audit asks for it. Karkhana gets it from the current clamp alone, without a PLC.",
    tex: String.raw`\text{OEE} = A \times P \times Q = \frac{\text{run}}{\text{planned}} \times \frac{\text{ideal cycle}\times\text{parts}}{\text{run}} \times \frac{\text{good}}{\text{parts}}`,
    example: "CNC-04 degraded: 0.861 × 0.630 × 0.940 = 51.0%. Healthy: 65.6%.",
    href: "/oee",
  },
  {
    id: "losses", term: "Six big losses", aka: ["six big losses", "losses", "microstop", "setup", "idle", "breakdown loss"],
    group: "Productivity",
    plain: "The six usual ways time is lost: breakdowns, setups, small stops, reduced speed, startup rejects and production rejects.",
    why: "They tell the supervisor which loss to fix first, in minutes.",
    href: "/oee",
  },
  {
    id: "kva", term: "kW, kVA and power factor", aka: ["kw", "kva", "power factor", "pf", "apparent power", "load"],
    group: "Energy & carbon",
    plain: "kW is the power that does work; kVA is what the supply has to deliver, including the part that only sloshes back and forth. Power factor is their ratio.",
    why: "Indian HT tariffs bill demand in kVA, so a poor power factor or a spike raises the bill.",
    tex: String.raw`\text{kVA} = \frac{\text{kW}}{PF}, \qquad S_{3\phi} = \sqrt{3}\, V_{LL} I`,
    example: "40 kW at PF 0.8 = 50 kVA.",
    href: "/energy",
  },
  {
    id: "demand", term: "Demand charge and the 15-minute peak", aka: ["demand charge", "peak demand", "15 minute", "md", "maximum demand", "bill", "बिल", "stagger"],
    group: "Energy & carbon",
    plain: "Part of the electricity bill is set by the highest 15-minute average demand (kVA) in the whole month, not by total energy.",
    why: "One careless restart after lunch can set the month's peak. Staggering restarts flattens it.",
    tex: String.raw`\text{charge} = \max_{15\text{ min}} \overline{\text{kVA}} \times \text{rate}`,
    example: "92.2 kVA (all restart together) → 81.6 kVA (6-minute stagger): 10.6 kVA × ₹350 = ₹3,698 a month.",
    href: "/energy",
  },
  {
    id: "scope2", term: "Scope 2 emissions and the grid factor", aka: ["scope 2", "carbon", "co2", "emission factor", "grid factor", "0.727", "carbon per part"],
    group: "Energy & carbon",
    plain: "Scope 2 is the CO₂ released by power stations to make the electricity a factory buys. The grid factor says how much CO₂ each unit of electricity carries.",
    why: "Buyers and the EU now ask for CO₂ per part. Karkhana allocates each machine's kWh to the parts it made.",
    tex: String.raw`\text{CO}_2 = \text{kWh} \times 0.727\ \tfrac{\text{kg}}{\text{kWh}}`,
    example: "CEA v20 weighted average for 2023-24: 0.727 tCO₂/MWh. 1,000 kWh → 727 kg CO₂.",
    href: "/carbon",
  },
  {
    id: "cbam", term: "CBAM", aka: ["cbam", "carbon border", "eu tax", "export carbon"],
    group: "Energy & carbon",
    plain: "The EU's Carbon Border Adjustment Mechanism: importers pay for the carbon in steel, aluminium and some other goods. Its definitive phase began on 1 January 2026.",
    why: "Small suppliers inside big exporters' chains will be asked for verified per-part emissions.",
    href: "/carbon",
  },
  {
    id: "contribution", term: "Contribution per hour", aka: ["contribution", "per hour", "machine hour", "lost production", "downtime cost"],
    group: "Money",
    plain: "What one hour of a machine running earns towards fixed costs and profit: revenue minus the variable cost of those parts.",
    why: "It turns hours of downtime into rupees. The decision engine multiplies it by the hours lost.",
    example: "Default ₹2,500 per hour × 30 hours of breakdown = ₹75,000 of lost contribution.",
    href: "/maintenance",
  },
  {
    id: "decision", term: "Planned vs breakdown cost", aka: ["planned", "breakdown", "repair cost", "wait", "cost of waiting", "saving", "खर्च", "कितना"],
    group: "Money",
    plain: "Two totals: fixing the part in a planned window, and waiting until it breaks. The difference is what acting early saves.",
    why: "It is the number the owner decides on.",
    tex: String.raw`\begin{aligned}C_{plan} &= P + L + h_{plan}\,o\,c\\ C_{break} &= 1.35P + 1.6L + h_{down}\,c + D + \text{penalty}\end{aligned}`,
    example: "₹18,000 + ₹6,000 = ₹24,000 planned. ₹24,300 + ₹9,600 + 30 × ₹2,500 + ₹25,000 + ₹20,000 = ₹1,53,900 breakdown. Saving ₹1,29,900.",
    href: "/maintenance",
  },
  {
    id: "sensitivity", term: "Sensitivity (tornado chart)", aka: ["sensitivity", "tornado", "range", "what if", "assumption"],
    group: "Money",
    plain: "How the saving changes when one uncertain input moves from low to high while the others stay put.",
    why: "The owner sees the range, not one number. Even the least favourable input keeps planning ₹74,900 cheaper.",
    example: "Downtime 8 h → 72 h: saving ₹74,900 → ₹2,34,900.",
    href: "/maintenance",
  },
  {
    id: "sha256", term: "SHA-256 fingerprint", aka: ["sha-256", "sha256", "fingerprint", "hash", "tamper", "seal", "verify", "record"],
    group: "Trust",
    plain: "A 64-character fingerprint computed from a file's exact content. Change one digit and the fingerprint changes completely.",
    why: "A lender can re-check a machine record and know it has not been edited since it was issued.",
    example: "The record is canonicalised (keys sorted) then hashed in the browser with Web Crypto.",
    href: "/record",
  },
  {
    id: "provenance", term: "Provenance marks", aka: ["provenance", "observed", "calculated", "inferred", "simulated", "real or simulated", "is this real"],
    group: "Trust",
    plain: "Every value carries a mark saying where it came from: observed (measured), calculated, inferred, or simulated.",
    why: "Honesty by design: a demo number is never passed off as a measurement.",
    href: "/",
  },
  {
    id: "cwru", term: "CWRU bearing data", aka: ["cwru", "case western", "real data", "dataset", "validation data"],
    group: "Trust",
    plain: "Public vibration recordings of real bearings, healthy and with seeded faults, from Case Western Reserve University.",
    why: "They test the method on real accelerometer data, not just the engine's own simulation.",
    example: "Files 97 (healthy) and 130 (outer-race fault 0.007 in): 14 of 14 windows separated, fault 39–50× the noise floor.",
    href: "/validation",
  },
];

export const GROUPS: Term["group"][] = ["Vibration", "Diagnosis", "Hardware", "Productivity", "Energy & carbon", "Money", "Trust"];

/** Finds glossary terms mentioned in free text (longest synonym first). */
export function findTerms(text: string) {
  const t = ` ${text.toLowerCase()} `;
  const hits: Term[] = [];
  for (const g of GLOSSARY) {
    if (g.aka.some((a) => (a.length <= 3 ? new RegExp(`[^a-z]${a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^a-z]`).test(t) : t.includes(a.toLowerCase())))) hits.push(g);
  }
  return hits;
}
