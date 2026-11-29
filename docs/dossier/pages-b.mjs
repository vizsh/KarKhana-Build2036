import { readFileSync } from "node:fs";
import { C, page, card, h2, h3, p, note, stat, pill, fig, table, svg, box, lane, arrow, label, badge, chart, m, M, formula } from "./lib.mjs";
import { amplitudeSpectrum, bandpass, envelope, noiseFloor, amplitudeNear, timeFeatures, bearingFrequencies } from "../../lib/engine/dsp.ts";

const PB = "Part B · Logic and mathematics";
const healthy = JSON.parse(readFileSync("public/data/cwru-normal-0hp.json", "utf8"));
const faulty = JSON.parse(readFileSync("public/data/cwru-or007-0hp.json", "utf8"));
const W = 4096;
const win = (rec, k = 0) => Float64Array.from(rec.samples.slice(k * 1531, k * 1531 + W));
const bf = bearingFrequencies(healthy.rpm / 60, healthy.bearing.n, healthy.bearing.d_in, healthy.bearing.D_in, 0);
function analyse(x, fs) {
  const lo = Math.min(2000, fs * 0.2), hi = Math.min(5000, fs * 0.45);
  const spec = amplitudeSpectrum(x, fs);
  const env = amplitudeSpectrum(envelope(bandpass(x, fs, lo, hi, 97)), fs);
  const floor = noiseFloor(env, 20, lo / 2);
  const a = amplitudeNear(env, bf.bpfo, 4).amp;
  return { spec, env, floor, ratio: a / floor, tf: timeFeatures(x) };
}
const H = analyse(win(healthy), healthy.fs), F = analyse(win(faulty), faulty.fs);
const fx = (v, d = 2) => Number(v).toFixed(d);

/* ---------------- B1 acquisition and quality ---------------- */
function acquisition() {
  const n = 600;
  const pts = (rec, off) => Array.from({ length: n }, (_, i) => [i / rec.fs * 1000, rec.samples[i] + off]);
  const wave = chart({
    h: 230, xr: [0, 50], yr: [-1.6, 2.6], xt: [0, 10, 20, 30, 40, 50], yt: [],
    series: [{ pts: pts(healthy, 1.4), tone: "ok", w: 1 }, { pts: pts(faulty, -0.2), tone: "inspect", w: 1 }],
    xl: "time, ms", pad: [24, 12, 30, 10],
    extra: (X, Y) => label(X(1), Y(2.4), "healthy · CWRU file 97", { tone: C.ok, anchor: "start", fs: 10 }) + label(X(1), Y(1.0), `outer-race fault · file 130 · impacts every 1/BPFO = ${fx(1000 / bf.bpfo, 1)} ms`, { tone: C.inspect, anchor: "start", fs: 10 }),
  });
  const body = `<div class="g2">
  <div>
    ${h2("From volts to acceleration")}
    ${formula(String.raw`a[n] = \frac{\big(c[n]\cdot \tfrac{3.3}{4095}\big) - V_{bias}}{S}\qquad S = 0.040\ \tfrac{\text{V}}{g}`, "c[n] is the raw 12-bit count; the bias is measured with the machine off; S is the conditioner's output sensitivity.")}
    ${formula(String.raw`i[n] = \Big(c[n]\cdot \tfrac{3.3}{4095} - 1.65\Big)\cdot 30\ \tfrac{\text{A}}{\text{V}}`, "Current from the SCT-013-030 (1 V at 30 A) around its 1.65 V bias.")}
    ${h2("Data-quality gate", "every window, before any feature")}
    ${table(["Check", "Rule", "Effect"], [
      ["Missing", `${m(String.raw`n_{miss} = \#\{x_i \notin \mathbb{R}\}`)}`, "> 1 % → poor"],
      ["Clipping", `${m(String.raw`|x_i| \ge 0.98\,R`)} (R = range)`, "> 0.1 % → poor"],
      ["Flatline", `${m(String.raw`\max x - \min x < 10^{-6}`)}`, "→ poor, sensor loose"],
      ["Noise floor", `${m(String.raw`\hat\sigma_n = \operatorname{med}|x_i - x_{i-1}| / \sqrt2`)}`, "reported, robust to tones"],
    ], "tight")}
    ${note("Garbage in must never become an alert. A poor window is stored for the record but skipped by the baseline and the tag, and the sensor hypothesis rises instead of the fault hypothesis.")}
  </div>
  <div>
    ${h2("Time-domain features")}
    ${formula(String.raw`\text{RMS} = \sqrt{\tfrac1N \textstyle\sum x_i^2}\qquad \text{CF} = \frac{\max|x_i|}{\text{RMS}}`, "Energy and peakiness of the window.")}
    ${formula(String.raw`\kappa = \frac{\tfrac1N\sum (x_i-\bar x)^4}{\big(\tfrac1N\sum (x_i-\bar x)^2\big)^2}\qquad \kappa_{\text{Gauss}} = 3`, "Kurtosis rises when short impacts appear in otherwise random vibration: the signature of a spall.")}
    ${table(["Feature (window 0)", "Healthy", "Outer-race fault", "Ratio"], [
      ["RMS, g", fx(H.tf.rms, 3), fx(F.tf.rms, 3), fx(F.tf.rms / H.tf.rms, 1) + "×"],
      ["Crest factor", fx(H.tf.crest), fx(F.tf.crest), fx(F.tf.crest / H.tf.crest, 1) + "×"],
      ["Kurtosis", fx(H.tf.kurtosis), fx(F.tf.kurtosis), fx(F.tf.kurtosis / H.tf.kurtosis, 1) + "×"],
      ["Envelope at BPFO ÷ floor", fx(H.ratio, 1), fx(F.ratio, 1), fx(F.ratio / H.ratio, 0) + "×"],
    ], "num")}
    <div class="g3 tight mt">${stat("12 kHz", "CWRU sampling rate")}${stat("4,096", "samples per window")}${stat("0.34 s", "of signal per window")}</div>
  </div>
</div>
${fig(wave, "Figure B1. The first 50 ms of a real healthy and a real faulty window (CWRU, drive end, 0 hp, 1,797 rpm). The faulty trace shows impacts repeating at the outer-race defect period; RMS alone understates how different they are.")}
<div class="g3">
  ${formula(String.raw`\text{SNR}_q = 6.02\,N + 1.76 = 74\ \text{dB}\ (N = 12)`, "Ideal 12-bit ADC; the ESP32 delivers about 9.5 effective bits, ≈ 59 dB.")}
  ${formula(String.raw`G_{FFT} = 10\log_{10}\tfrac{N}{2} = 33\ \text{dB}`, "Processing gain of a 4,096-point FFT: a tone stands 33 dB clearer than broadband noise.")}
  ${formula(String.raw`a_{LSB} = \frac{3.3/4095}{0.040} \approx 20\ \text{m}g`, "One ADC step in acceleration; spectral lines far below this are still resolved thanks to the gain.")}
</div>
<div class="g2">
  ${formula(String.raw`N_{imp} = \text{BPFO}\cdot\frac{N}{f_s} = 107.4 \times \frac{4096}{12\,000} \approx 37`, "Defect impacts captured per window: enough for the envelope line to rise well above the floor.")}
  ${formula(String.raw`\Delta f < \tfrac12\,(\text{BPFI} - \text{BPFO}) = 27\ \text{Hz}`, "Resolution needed to tell an inner-race from an outer-race fault on the test bearing; 2.93 Hz is ample.")}
</div>`;
  return page({ part: PB, kicker: "B1 · Acquisition", title: "Acquisition and data quality", lede: "Every decision starts as a window of raw samples. The first job is to convert counts to physical units and refuse anything that cannot be trusted.", body });
}

/* ---------------- B2 spectral analysis ---------------- */
function chainDiagram() {
  let s = "";
  s += box(10, 70, 110, 60, "x[n]", ["4096 samples", "fs, unit"], "signal", { center: true });
  s += box(150, 20, 120, 50, "detrend + Hann", ["w[n]"], "alu", { center: true, sfs: 9.5 });
  s += box(300, 20, 110, 50, "FFT radix-2", ["O(N log N)"], "alu", { center: true, sfs: 9.5 });
  s += box(440, 20, 130, 50, "|X_k| · 2/Σw", ["amplitude spectrum"], "alu", { center: true, sfs: 9.5 });
  s += box(600, 6, 170, 36, "peaks: top 8 local max", [], "dim", { fs: 10.5 });
  s += box(600, 48, 170, 36, "1× and 2× (imbalance)", [], "dim", { fs: 10.5 });
  s += box(150, 130, 120, 50, "FIR band-pass", ["97 taps, 2–5 kHz"], "brass", { center: true, sfs: 9.5 });
  s += box(300, 130, 110, 50, "Hilbert", ["analytic z[n]"], "brass", { center: true, sfs: 9.5 });
  s += box(440, 130, 130, 50, "e[n] = |z[n]|", ["envelope"], "brass", { center: true, sfs: 9.5 });
  s += box(600, 130, 110, 50, "Hann + FFT", ["env. spectrum"], "brass", { center: true, sfs: 9.5 });
  s += box(740, 100, 120, 44, "A(BPFO ± 4 Hz)", ["ENBW energy"], "inspect", { center: true, sfs: 9 });
  s += box(740, 156, 120, 44, "floor = median", ["20 Hz … lo/2"], "inspect", { center: true, sfs: 9 });
  s += box(886, 120, 104, 60, "ρ = A / floor", ["→ robust z"], "stop", { center: true, sfs: 9.5 });
  s += box(150, 200, 120, 40, "time features", [], "ok", { center: true, fs: 11 });
  s += box(300, 200, 270, 40, "RMS · peak · crest · kurtosis · σ", [], "ok", { center: true, fs: 10.5 });
  s += arrow("M120,90 C135,90 135,45 149,45", "alu");
  s += arrow("M120,100 C135,100 135,155 149,155", "brass");
  s += arrow("M120,112 C135,112 135,220 149,220", "ok");
  s += arrow("M270,45 L299,45", "alu"); s += arrow("M410,45 L439,45", "alu");
  s += arrow("M570,40 L599,26", "alu"); s += arrow("M570,50 L599,64", "alu");
  s += arrow("M270,155 L299,155", "brass"); s += arrow("M410,155 L439,155", "brass"); s += arrow("M570,155 L599,155", "brass");
  s += arrow("M710,150 L739,124", "inspect"); s += arrow("M710,160 L739,176", "inspect");
  s += arrow("M860,122 L885,140", "stop"); s += arrow("M860,178 L885,160", "stop");
  s += arrow("M270,220 L299,220", "ok");
  return svg(1000, 250, s);
}
function spectral() {
  const body = `${fig(chainDiagram(), "Figure B2. The DSP chain run on every vibration window, identically in the browser, on the server and in tests. Three branches: the amplitude spectrum (shaft faults), the envelope spectrum (bearing faults) and time features (impulsiveness).")}
<div class="g2">
  <div>
    ${h3("Window and transform")}
    ${formula(String.raw`w[n] = \tfrac12 - \tfrac12\cos\!\frac{2\pi n}{N-1},\qquad X_k = \sum_{n=0}^{N-1} \big(x[n]-\bar x\big)\,w[n]\,e^{-j2\pi kn/N}`, "Hann window: −31 dB first side lobe, so a strong 1× line does not bury a weak defect line.")}
    ${formula(String.raw`A_k = \frac{c_k\,|X_k|}{\sum_n w[n]},\quad c_0 = 1,\ c_{k>0} = 2`, "Amplitude-corrected single-sided spectrum: a sine of amplitude A reads A.")}
    ${h3("Reading a line between bins")}
    ${formula(String.raw`\hat A = \sqrt{\frac{1}{1.5}\sum_{k=k^*-2}^{k^*+2} A_k^2},\qquad \delta = \frac{\tfrac12(A_{k^*-1}-A_{k^*+1})}{A_{k^*-1}-2A_{k^*}+A_{k^*+1}}`, "Energy over the main lobe divided by the Hann ENBW (1.5 bins) removes up to 1.4 dB scalloping loss; parabolic interpolation places the peak at (k* + δ)·Δf with |δ| ≤ ½.")}
  </div>
  <div>
    ${h3("Band-pass before the envelope")}
    ${formula(String.raw`h[k] = \frac{\sin(2\pi f_2 k) - \sin(2\pi f_1 k)}{\pi k}\,w[k],\quad f_{1,2} = \tfrac{f_{lo,hi}}{f_s}`, "Windowed-sinc FIR, 97 taps. Band: lo = min(2 kHz, 0.2 fs), hi = min(5 kHz, 0.45 fs): the structural resonance band that impacts excite.")}
    ${h3("Why a radix-2 FFT in plain TypeScript")}
    ${p("An iterative Cooley–Tukey FFT with bit-reversal runs a 4,096-point transform in well under a millisecond in V8, has no native dependency, and gives bit-identical results in the browser, in serverless functions and in CI. That makes every number on screen reproducible from the stored window.")}
    <div class="g2 tight">${card(`<div class="k">Complexity</div>${M(String.raw`\mathcal O(N\log_2 N) = 4096 \times 12`)}`)}${card(`<div class="k">Bin width</div>${M(String.raw`\Delta f = f_s/N = 2.93\ \text{Hz}`)}`)}</div>
    ${note("Peaks in the plain spectrum identify shaft-rate problems (imbalance at 1×, misalignment at 2×). Bearing defects hide there because their energy sits at a resonance far above the defect frequency; the envelope branch recovers it.", "Two spectra, two fault families")}
  </div>
</div>
${table(["Parameter", "Value", "Reason"], [
  ["Window length N", "4,096 samples", "0.32–0.34 s: long enough for ≥ 30 defect impacts at 100 Hz, short enough to stay inside one operating state"],
  ["FIR length", "97 taps (group delay 48 samples ≈ 4 ms)", "steep enough to reject shaft harmonics below 2 kHz; cheap enough for a serverless call"],
  ["Defect search", "± 4 Hz around BPFO, BPFI", "kinematic frequencies shift 1–2 % with slip and speed error"],
  ["Noise-floor band", "20 Hz to f_lo / 2", "wide, below the resonance band, excludes DC drift"],
], "tight")}
`;
  return page({ part: PB, kicker: "B2 · Spectral analysis", title: "Spectral analysis", lede: "Frequency is where machine faults become specific: each mechanical defect repeats at a rate fixed by geometry and speed. The chain below turns 4,096 samples into a handful of physically meaningful numbers.", body });
}

/* ---------------- B3 bearing physics ---------------- */
function bearingFigure() {
  const cx = 170, cy = 165, Ro = 140, Ri = 72, rb = 26;
  let s = `<circle cx="${cx}" cy="${cy}" r="${Ro + 16}" fill="#2a2f30" stroke="${C.alu}" stroke-opacity="0.5"/><circle cx="${cx}" cy="${cy}" r="${Ro}" fill="#1b1f20" stroke="${C.alu}" stroke-opacity="0.5"/>
<circle cx="${cx}" cy="${cy}" r="${Ri}" fill="#2a2f30" stroke="${C.alu}" stroke-opacity="0.5"/><circle cx="${cx}" cy="${cy}" r="${Ri - 18}" fill="${C.bg}" stroke="${C.alu}" stroke-opacity="0.4"/>
<circle cx="${cx}" cy="${cy}" r="${(Ro + Ri) / 2}" fill="none" stroke="${C.brass}" stroke-dasharray="5 4" stroke-opacity="0.8"/>`;
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * Math.PI) / 9 - Math.PI / 2;
    s += `<circle cx="${cx + ((Ro + Ri) / 2) * Math.cos(a)}" cy="${cy + ((Ro + Ri) / 2) * Math.sin(a)}" r="${rb}" fill="#3a4041" stroke="${C.alu}" stroke-opacity="0.7"/>`;
  }
  s += `<path d="M${cx - 16},${cy + Ro - 1} q16,-9 32,0" fill="${C.stop}" stroke="${C.stop}"/>`;
  s += label(cx, cy + Ro + 34, "spall on the outer race (fixed, load zone)", { tone: C.stop, fs: 10 });
  s += arrow(`M${cx},${cy} L${cx + ((Ro + Ri) / 2) * Math.cos(-0.25)},${cy + ((Ro + Ri) / 2) * Math.sin(-0.25)}`, "brass");
  s += label(cx + 40, cy - 8, "D/2 (pitch)", { tone: C.brass, fs: 10 });
  const bx = cx + ((Ro + Ri) / 2) * Math.cos(-Math.PI / 2), by = cy + ((Ro + Ri) / 2) * Math.sin(-Math.PI / 2);
  s += `<line x1="${bx - rb}" y1="${by}" x2="${bx + rb}" y2="${by}" stroke="${C.signal}" stroke-width="2"/>`;
  s += label(bx + 52, by + 4, "d (ball)", { tone: C.signal, fs: 10 });
  s += label(cx, 18, "n rolling elements, contact angle α", { fs: 10, tone: C.dim });
  // impact train
  const x0 = 380;
  s += `<text x="${x0}" y="40" font-size="12" font-weight="600" fill="${C.fg}">What the accelerometer sees</text>`;
  let d = `M${x0},120`;
  for (let i = 0; i < 260; i++) {
    const t = i / 260;
    const ph = (t * 6) % 1;
    const imp = Math.exp(-ph * 22) * Math.sin(i * 1.9) * 38;
    d += ` L${x0 + i * 2.2},${120 - imp - Math.sin(i * 0.37) * 4}`;
  }
  s += `<path d="${d}" fill="none" stroke="${C.inspect}" stroke-width="1.3"/>`;
  for (let k = 0; k < 6; k++) s += `<line x1="${x0 + (k * 572) / 6}" x2="${x0 + (k * 572) / 6}" y1="66" y2="172" stroke="${C.brass}" stroke-dasharray="2 3" stroke-opacity="0.6"/>`;
  s += arrow(`M${x0},186 L${x0 + 95},186`, "brass", { both: true });
  s += label(x0 + 48, 200, "T = 1 / BPFO", { tone: C.brass, fs: 10 });
  s += `<text x="${x0}" y="240" font-size="11" fill="${C.dim}">Each ball strikes the spall once per pass: a train of decaying</text><text x="${x0}" y="255" font-size="11" fill="${C.dim}">resonance bursts. The burst rate is BPFO; the ringing frequency is</text><text x="${x0}" y="270" font-size="11" fill="${C.dim}">the housing resonance (kHz). Demodulating the bursts (envelope)</text><text x="${x0}" y="285" font-size="11" fill="${C.dim}">recovers the rate, which identifies the faulty component.</text>`;
  return svg(1000, 330, s);
}
function bearings() {
  const cnc = bearingFrequencies(8000 / 60, 18, 11.1, 92, 15);
  const cw = bf;
  const body = `${fig(bearingFigure(), "Figure B3. Rolling-element bearing geometry and the impact train a localised outer-race defect produces.")}
<div class="g2">
  <div>
    ${formula(String.raw`r = \frac{d}{D}\cos\alpha,\qquad f_r = \frac{\text{rpm}}{60}`, "Geometry ratio and shaft frequency.")}
    ${formula(String.raw`\begin{aligned}\text{FTF} &= \tfrac{f_r}{2}(1-r) &\quad \text{BPFO} &= \tfrac{n}{2}f_r(1-r)\\ \text{BPFI} &= \tfrac{n}{2}f_r(1+r) &\quad \text{BSF} &= \tfrac{D}{2d}f_r(1-r^2)\end{aligned}`, "Cage, outer-race, inner-race and ball-spin frequencies (kinematic, no slip).")}
    ${note("The outer race is fixed in the housing, so a spall there sits in the load zone and is struck at a steady rate: BPFO is the cleanest early signal. Inner-race and ball defects rotate in and out of load, adding modulation at fr and FTF.", "Why BPFO first")}
  </div>
  <div>
    ${table(["Quantity", "CNC-04 spindle", "CWRU 6205 (test rig)"], [
      ["Speed", "8,000 rpm", "1,797 rpm"],
      ["n, d, D, α", "18, 11.1 mm, 92 mm, 15°", "9, 7.94 mm, 39.04 mm, 0°"],
      ["r = (d/D) cos α", fx(11.1 / 92 * Math.cos(Math.PI / 12), 4), fx(0.3126 / 1.537, 4)],
      ["f_r (Hz)", fx(cnc.fr), fx(cw.fr)],
      ["FTF (Hz)", fx(cnc.ftf), fx(cw.ftf)],
      ["<b>BPFO (Hz)</b>", `<b>${fx(cnc.bpfo)}</b>`, `<b>${fx(cw.bpfo)}</b>`],
      ["BPFI (Hz)", fx(cnc.bpfi), fx(cw.bpfi)],
      ["BSF (Hz)", fx(cnc.bsf), fx(cw.bsf)],
      ["BPFO / f_r", fx(cnc.bpfo / cnc.fr, 3), fx(cw.bpfo / cw.fr, 3)],
    ], "num")}
    <div class="g2 tight mt">${stat(fx(cw.bpfo, 1) + " Hz", "predicted CWRU BPFO")}${stat("107.3 Hz", "measured envelope peak", "b")}</div>
  </div>
</div>
${h2("The harmonic series in real data", "CWRU outer-race fault, window 0, amplitude ÷ noise floor")}
${table(["Line", ...[1, 2, 3, 4, 5].map((h) => h + "× BPFO")], [
  ["Frequency (Hz)", ...[1, 2, 3, 4, 5].map((h) => fx(h * bf.bpfo, 1))],
  ["Faulty bearing", ...[1, 2, 3, 4, 5].map((h) => fx(amplitudeNear(F.env, h * bf.bpfo, 4).amp / F.floor, 1) + "×")],
  ["Healthy bearing", ...[1, 2, 3, 4, 5].map((h) => fx(amplitudeNear(H.env, h * bf.bpfo, 4).amp / H.floor, 1) + "×")],
], "num")}
${p("A genuine outer-race defect produces a family of lines at integer multiples of BPFO; a single coincidental peak does not. The harmonic family is why a mistri can trust the call, and it is shown on the diagnosis charts with markers at each multiple.", "sm")}`;
  return page({ part: PB, kicker: "B3 · Bearing physics", title: "Bearing defect physics", lede: "Bearings fail first and most expensively on a CNC spindle. Their geometry predicts exactly where in the spectrum each kind of damage will appear, so detection is a matter of looking at the right frequency, not training a black box.", body });
}

/* ---------------- B4 envelope and CWRU ---------------- */
function envelopeChart() {
  const lim = 560;
  const sel = (S) => { const out = []; for (let k = 1; k < S.env.amp.length && S.env.freq[k] <= lim; k++) out.push([S.env.freq[k], S.env.amp[k] / S.floor]); return out; };
  const marks = [1, 2, 3, 4, 5].map((h) => h * bf.bpfo);
  return chart({
    h: 470, xr: [0, lim], yr: [0, Math.ceil(F.ratio / 10) * 10 + 10], xt: [0, 100, 200, 300, 400, 500], yt: [0, 20, 40, 60],
    series: [{ pts: sel(F), tone: "inspect", w: 1.3, area: true }, { pts: sel(H), tone: "ok", w: 1.3 }],
    xl: "envelope frequency, Hz", yl: "amplitude ÷ noise floor",
    extra: (X, Y) => marks.map((f, i) => `<line x1="${X(f)}" x2="${X(f)}" y1="${Y(Math.ceil(F.ratio / 10) * 10 + 8)}" y2="${Y(0)}" stroke="${C.brass}" stroke-dasharray="3 3" stroke-opacity="0.7"/>` + label(X(f), Y(Math.ceil(F.ratio / 10) * 10 + 6), i ? `${i + 1}×` : `BPFO ${fx(bf.bpfo, 1)} Hz`, { tone: C.brass, fs: 9.5 })).join("") + label(X(470), Y(40), "faulty", { tone: C.inspect }) + label(X(470), Y(6), "healthy", { tone: C.ok }),
  });
}
function cwruChart() {
  const ev = JSON.parse(readFileSync("public/data/eval.json", "utf8"));
  const h = ev.cwru[0].ratios, f = ev.cwru[1].ratios;
  return chart({
    w: 460, h: 360, xr: [0.5, 7.5], yr: [1, 100], logy: true, xt: [], yt: [1, 2, 6, 10, 50, 100],
    series: [{ pts: h.map((v, i) => [i + 1, v]), tone: "ok", w: 0, dots: true, r: 5 }, { pts: f.map((v, i) => [i + 1, v]), tone: "inspect", w: 0, dots: true, r: 5 }],
    xl: "window (7 independent windows per recording)", yl: "ratio (log)",
    extra: (X, Y) => `<line x1="${X(0.5)}" x2="${X(7.5)}" y1="${Y(6)}" y2="${Y(6)}" stroke="${C.stop}" stroke-dasharray="6 4"/>` + label(X(7.3), Y(6) - 4, "decision line 6×", { tone: C.stop, anchor: "end" }) + label(X(1), Y(70), `faulty: ${Math.min(...f)}–${Math.max(...f)}×`, { tone: C.inspect, anchor: "start" }) + label(X(1), Y(1.25), `healthy: ${Math.min(...h)}–${Math.max(...h)}×`, { tone: C.ok, anchor: "start" }),
  });
}
function envelopePage() {
  const body = `<div class="g2">
  <div>${formula(String.raw`z[n] = x_{bp}[n] + j\,\mathcal H\{x_{bp}\}[n],\qquad e[n] = |z[n]|`, "Analytic signal and envelope of the band-passed window.")}</div>
  <div>${formula(String.raw`Z_k = \begin{cases} X_k & k = 0,\ \tfrac N2\\ 2X_k & 0 < k < \tfrac N2 \\ 0 & k > \tfrac N2\end{cases}\quad e = \big|\operatorname{IFFT}(Z)\big|`, "The Hilbert transform computed in the frequency domain.")}</div>
</div>
${fig(envelopeChart(), "Figure B4. Real envelope spectra, normalised by each window's own noise floor. The faulty bearing shows a line at the predicted BPFO and its harmonics; the healthy bearing shows none.")}
<div class="g2">
  <div>
    ${formula(String.raw`\rho = \frac{\hat A_{env}(\text{BPFO} \pm 4\,\text{Hz})}{\operatorname{median}\{A_{env}(f) : 20\,\text{Hz} \le f \le f_{lo}/2\}}`, "The defect ratio: dimensionless, independent of sensor gain and mounting, and comparable across machines.")}
    ${note("A median over a wide band is barely moved by the few lines a fault creates, so the floor tracks the machine's background noise even while the defect grows. A mean would rise with the fault and hide it.", "Why the median floor")}
  </div>
  <div>${fig(cwruChart(), "Figure B5. Defect ratio across 14 independent real windows. Every healthy window sits below 3×, every faulty one above 38×.")}</div>
</div>
<div class="g4 tight">${stat("2.41×", "healthy median ratio", "g")}${stat("44.7×", "faulty median ratio", "b")}${stat("6×", "CWRU decision line")}${stat("14 / 14", "windows on the correct side")}</div>`;
  return page({ part: PB, kicker: "B4 · Envelope analysis", title: "Envelope analysis and the CWRU proof", lede: "Demodulation turns a burst train into a clean line at the defect rate. Run on the Case Western Reserve University bearing recordings, the method separates healthy from damaged bearings with a wide margin.", body });
}

/* ---------------- B5 features, baselines, strength ---------------- */
function squashChart() {
  const sq = (z) => (z <= 3 ? 0 : 1 - Math.exp(-(z - 3) / 4));
  const pts = Array.from({ length: 201 }, (_, i) => [i / 10, sq(i / 10)]);
  const zs = [[0.4, "INSPECT 0.40", "ok"], [0.72, "ATTENTION 0.72", "inspect"], [0.85, "STOP 0.85", "stop"]];
  return chart({
    w: 460, h: 215, xr: [0, 20], yr: [0, 1], xt: [0, 3, 5, 8, 11, 15, 20], yt: [0, 0.4, 0.72, 0.85, 1],
    series: [{ pts, tone: "brass", w: 2.4, area: true }], xl: "robust z-score", yl: "s(z)",
    extra: (X, Y) => zs.map(([v, t, tone]) => { const z = 3 - 4 * Math.log(1 - v); return `<line x1="${X(0)}" x2="${X(z)}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C[tone]}" stroke-dasharray="4 3"/><line x1="${X(z)}" x2="${X(z)}" y1="${Y(v)}" y2="${Y(0)}" stroke="${C[tone]}" stroke-dasharray="4 3"/>` + label(X(z) + 6, Y(v) + 14, `${t} at z = ${z.toFixed(1)}`, { tone: C[tone], anchor: "start", fs: 9.5 }); }).join("") + label(X(1.5), Y(0.12), "dead zone", { fs: 9.5 }),
  });
}
function features() {
  const body = `<div class="g2">
  <div>
    ${h2("Learning normal")}
    ${formula(String.raw`\tilde x = \operatorname{median}(x_1..x_W),\qquad \text{MAD} = \max\!\big(\operatorname{median}|x_i - \tilde x|,\ 0.03\,|\tilde x|,\ 10^{-6}\big)`, "Learned per machine × channel × operating state from the first W windows (default W = 30).")}
    ${formula(String.raw`z = \frac{x - \tilde x}{1.4826\cdot \text{MAD}}`, "1.4826·MAD equals σ for Gaussian data, but one wild window cannot inflate it: the breakdown point is 50 % against 0 % for mean and standard deviation.")}
    ${h2("From z-scores to evidence strength")}
    ${formula(String.raw`s(z) = \begin{cases}0 & z \le 3\\ 1 - e^{-(z-3)/4} & z > 3\end{cases}`, "")}
    ${formula(String.raw`S = 0.55\,s(z_{\rho}) + 0.25\,s(z_{\kappa}) + 0.20\,s(z_{\text{RMS}})\ \in [0,1]`, "Weighted by diagnostic specificity: the envelope ratio is direct evidence of a bearing defect; kurtosis and RMS corroborate.")}
  </div>
  <div>
    ${fig(squashChart(), "Figure B6. The squash function maps an unbounded z-score to [0, 1] with a dead zone below three robust deviations.")}
    ${table(["Evidence present", "Max S", "Highest tag"], [
      ["Envelope alone", "0.55", pill("INSPECT", "ok")],
      ["Envelope + kurtosis", "0.80", pill("ATTENTION", "inspect")],
      ["Envelope + kurtosis + RMS", "1.00", pill("STOP", "stop") + " if T > 60 °C"],
      ["Kurtosis + RMS, no envelope", "0.45", pill("INSPECT", "ok")],
    ], "tight")}
    ${note("No single feature can push a machine past INSPECT. ATTENTION needs the defect line and impulsiveness together; STOP needs all three plus heat. This is what keeps one noisy indicator from stopping a machine.", "A built-in second opinion")}
  </div>
</div>
<div class="g4 tight">
  ${card(`${h3("Per operating state")}${p("Separate baselines for cutting, idle and any: vibration while cutting is several times higher than at idle.", "sm")}`)}
  ${card(`${h3("Fallback scoring")}${p("While a new state learns, windows are scored against an already-learned state of the same machine, so faults are never masked.", "sm")}`)}
  ${card(`${h3("No learning while flagged")}${p("Learning pauses whenever the tag is INSPECT or above, so damage is never absorbed into normal.", "sm")}`)}
  ${card(`${h3("Reset on repair")}${p("Completing a work order deletes the machine's baselines: a new bearing sounds different and is learned again.", "sm")}`)}
</div>
${h2("Worked example", "CNC-04 at STOP in the live run (page 09)")}
${table(["Feature", "Now", "Baseline median", "Robust z", "s(z)", "Weight", "Contribution"], [
  ["Envelope ratio ρ", "51.34", "3.04", "182", "1.00", "0.55", "0.55"],
  ["Kurtosis κ", "7.63", "2.83", "38.1", "1.00", "0.25", "0.25"],
  ["RMS (g)", "0.6864", "0.0733", "188", "1.00", "0.20", "0.20"],
  ["<b>Strength S</b>", "", "", "", "", "", "<b>1.00</b> · bearing 66.5 °C → STOP"],
], "num")}`;
  return page({ part: PB, kicker: "B5 · Baselines", title: "Features, robust baselines and evidence strength", lede: "Absolute vibration limits (ISO 10816 style) ignore that every machine, mounting and job is different. Karkhana compares each machine with itself, using statistics that a single bad reading cannot distort.", body });
}

/* ---------------- B6 tag state machine ---------------- */
function stateDiagram() {
  let s = "";
  const st = (x, y, name, sub, tone) => box(x, y, 150, 62, name, sub, tone, { center: true, fs: 15, sfs: 9.5, sw: 2, so: 0.9 });
  s += st(20, 150, "LEARNING", ["W windows per state"], "dim");
  s += st(250, 150, "OK", ["S below 0.40"], "ok");
  s += st(480, 40, "INSPECT", ["S > 0.40"], "ok");
  s += st(710, 40, "ATTENTION", ["S > 0.72"], "inspect");
  s += st(710, 262, "STOP", ["S > 0.85 & T > 60 °C"], "stop");
  s += st(480, 262, "OFFLINE", ["no data 3 intervals"], "dim");
  s += arrow("M170,181 L249,181", "ok", { w: 2 });
  s += label(210, 170, "W learned", { fs: 9.5, tone: C.ok });
  s += arrow("M400,160 C430,120 440,80 479,70", "inspect", { w: 1.8 });
  s += label(420, 112, "3 of 5 > 0.40", { fs: 9.5, tone: C.inspect });
  s += arrow("M630,62 L709,62", "inspect", { w: 1.8 });
  s += label(670, 52, "3 of 5 > 0.72", { fs: 9.5, tone: C.inspect });
  s += arrow("M790,102 L790,261", "stop", { w: 1.8 });
  s += label(845, 180, "3/5 > 0.85, T > 60", { fs: 9.5, tone: C.stop });
  s += arrow("M400,170 C520,150 640,120 709,90", "stop", { w: 1.2, dash: "5 3" });
  s += label(560, 150, "jump to highest level met", { fs: 9, tone: C.stop });
  s += arrow("M709,82 L631,82", "ok", { dash: "4 3" });
  s += label(670, 96, "5 of 5 < 0.62", { fs: 9.5, tone: C.ok });
  s += arrow("M479,88 C440,110 420,150 401,170", "ok", { dash: "4 3" });
  s += label(452, 140, "5/5 < 0.30", { fs: 9.5, tone: C.ok });
  s += arrow("M740,261 L740,103", "ok", { dash: "4 3" });
  s += label(700, 220, "5/5 < 0.75", { fs: 9.5, tone: C.ok });
  s += arrow("M709,293 L631,293", "dim", { dash: "3 3" });
  s += arrow("M480,293 C400,293 350,260 340,213", "dim", { dash: "3 3" });
  s += label(380, 268, "any state → OFFLINE → re-evaluate", { fs: 9, tone: C.faint });
  s += arrow("M860,293 C960,293 960,360 600,360 L95,360 L95,213", "brass", { w: 1.6 });
  s += label(520, 352, "work order completed → baselines deleted → LEARNING", { fs: 9.5, tone: C.brass });
  s += `<rect x="20" y="20" width="410" height="98" rx="8" fill="rgba(255,255,255,0.02)" stroke="${C.line}"/>`;
  s += `<text x="32" y="42" font-size="11.5" font-weight="600" fill="${C.fg}">Escalation side effects</text>`;
  ["ATTENTION / STOP: alert (severity warning / critical)", "draft work order priced by decide()", "WhatsApp approval request to the owner", "event on the timeline + audit entry"].forEach((t, i) => (s += `<text x="32" y="${62 + i * 14}" font-size="10" fill="${C.dim}" font-family="Geist Mono, monospace">· ${t}</text>`));
  return svg(1000, 375, s);
}
function stateMachine() {
  const trace = [
    [10, "17 %", "0.99", "OK", "1 of 5 above 0.72"],
    [11, "33 %", "1.00", "OK", "2 of 5"],
    [12, "50 %", "1.00", "ATTENTION", "3 of 5 above 0.72 (and 0.40): jump two levels"],
    [15, "100 %", "1.00", "STOP", "3 of 5 above 0.85 and 66 °C > 60 °C"],
    [17, "100 %", "1.00", "STOP", "idle window: scored against the cutting baseline"],
  ];
  const body = `${fig(stateDiagram(), "Figure B7. The tag state machine. Solid arrows escalate when 3 of the last 5 windows agree; dashed arrows step down one level only when all 5 windows are below the level's threshold minus 0.10.")}
<div class="g2">
  <div>
    ${formula(String.raw`\text{up}(\ell) \iff \#\{\,i \in \text{last }5 : S_i > T_\ell\,\} \ge 3`, "Debounce: one impact, a tool change or a door slam cannot escalate.")}
    ${formula(String.raw`\text{down}(\ell) \iff \forall\, i \in \text{last }5 : S_i < T_\ell - 0.10`, "Hysteresis: a machine hovering at a threshold cannot flap between states.")}
    ${p("With windows every 10 s, a genuine fault escalates in 30 s; a transient needs to persist for three of five windows, which almost never happens by chance: if a single window exceeds a level with probability q, a false escalation needs at least 3 of 5, so it occurs with probability " + m(String.raw`\sum_{k=3}^{5}\binom5k q^k(1-q)^{5-k} \approx 10q^3`) + ", i.e. 0.001 % for q = 1 %.", "sm")}
  </div>
  <div>${h3("Trace from the live end-to-end run (CNC-04, degrade scenario)")}
  ${table(["#", "Fault mix", "S", "Tag", "Why"], trace.map((r) => [r[0], r[1], r[2], r[3] === "STOP" ? pill("STOP", "stop") : r[3] === "ATTENTION" ? pill("ATTENTION", "inspect") : pill("OK", "ok"), r[4]]), "tight")}
  ${p("Learning took 6 windows in this run (BASELINE_WINDOWS = 6 for the test; 30 in production).", "sm dim")}
  </div>
</div>
${table(["Parameter", "Default", "Effect of raising it"], [
  ["Thresholds INSPECT / ATTENTION / STOP", "0.40 / 0.72 / 0.85", "fewer, later alerts"],
  ["Agreement to escalate", "3 of last 5 windows", "slower, steadier escalation"],
  ["Hysteresis", "0.10 below the level", "less flapping, slower recovery"],
  ["STOP temperature gate", "60 °C", "STOP reserved for hotter bearings"],
  ["Offline rule", "silent > 3 intervals (≥ 2 min); one alert per 6 h", "fewer offline alerts"],
], "tight")}
<div class="g4 tight">${stat("≈ 30 s", "to escalate at a 10 s interval")}${stat("≥ 50 s", "to step down one level")}${stat("10⁻⁵", "false escalation at q = 1 %", "g")}${stat("4 + 2", "tag levels + learning, offline")}</div>`;
  return page({ part: PB, kicker: "B6 · Decisions", title: "The tag state machine", lede: "The tag is the one thing a shop-floor team acts on, so it must be stable. It moves only on persistent evidence, steps down cautiously, and every transition is recorded.", body });
}

/* ---------------- B7 hypotheses ---------------- */
function fusionDiagram() {
  let s = "";
  const feats = [["ρ envelope @ BPFO", "inspect"], ["kurtosis κ", "inspect"], ["RMS", "alu"], ["bearing temp", "stop"], ["lost motion", "signal"], ["reversal knock", "signal"], ["servo load", "signal"], ["1× amplitude", "brass"], ["2× amplitude", "brass"], ["data quality", "dim"]];
  feats.forEach(([n, t], i) => (s += box(10, 10 + i * 34, 150, 28, n, [], t, { fs: 10.5 })));
  feats.forEach((_, i) => (s += box(200, 10 + i * 34, 70, 28, "z → s(z)", [], "dim", { fs: 9.5, center: true }) + arrow(`M160,${24 + i * 34} L199,${24 + i * 34}`, "alu", { w: 1 })));
  const hyp = [["Bearing (outer race)", 40, "0.50 ρ + 0.25 κ + 0.15 RMS + 0.10 T", "inspect", [0, 1, 2, 3]], ["X-axis backlash", 125, "0.60 lost + 0.30 knock + 0.10 load", "signal", [4, 5, 6]], ["Imbalance / misalignment", 210, "0.60·1× + 0.40·2×", "brass", [7, 8]], ["Sensor or data problem", 290, "good 0.02 · usable 0.35 · poor 0.90", "dim", [9]]];
  for (const [n, y, f, t, ins] of hyp) {
    s += box(420, y, 260, 56, n, [f], t, { sfs: 9 });
    for (const i of ins) s += arrow(`M270,${24 + i * 34} C340,${24 + i * 34} 350,${y + 28} 419,${y + 28}`, t, { w: 1, o: 0.6 });
  }
  s += box(730, 140, 120, 80, "argmax S", ["sort by strength", "keep runners-up"], "brass", { center: true, sfs: 9 });
  for (const [, y] of hyp) s += arrow(`M680,${y + 28} C705,${y + 28} 705,180 729,180`, "alu", { w: 1 });
  s += box(880, 110, 110, 140, "Tag + card", ["fault, strength", "confidence", "evidence table", "alternatives", "limitations", "next check"], "stop", { sfs: 9 });
  s += arrow("M850,180 L879,180", "stop", { w: 2 });
  return svg(1000, 352, s);
}
function hypotheses() {
  const body = `${fig(fusionDiagram(), "Figure B8. Evidence fusion in the diagnosis engine. Each fault family has its own weighted evidence; hypotheses compete, and the losing ones stay visible as alternatives.")}
<div class="g2">
  <div>
    ${h3("Backlash from the axis trace")}
    ${formula(String.raw`\bar e_{\pm} = \operatorname{mean}\{\,e_i : \text{dir}_i = \pm1,\ |i - r| > 0.25\,f_s\,\}`, "Mean following error in each direction, away from reversals r.")}
    ${formula(String.raw`b = \bar e_{+} - \bar e_{-} - 2\,v\,\tau`, "Servo lag τ makes the two directions differ by 2vτ even with no play; whatever is left is lost motion.")}
    ${h3("Confidence wording")}
    ${table(["Strength", "Confidence", "Tag (diagnosis view)"], [["> 0.72", "high", "ATTENTION, or STOP if > 0.85 and T > 60 °C"], ["0.40–0.72", "medium", "INSPECT"], ["≤ 0.40", "low", "OK"]], "tight")}
  </div>
  <div>
    ${h3("In the diagnosis engine the squash is smooth")}
    ${formula(String.raw`s(z) = 1 - e^{-\max(0,z)/6}`, "Gentler, so small deviations still show as partial evidence for the analyst; the server path uses the dead-zone form for alerting.")}
    ${note("Evidence strength is not a probability of failure. It is a bounded score of how far the evidence departs from this machine's normal, chosen so it can be explained line by line. Calling it a probability would claim a calibration the data cannot yet support.", "Honest wording")}
    ${h3("Every hypothesis carries")}
    <ul class="ticks sm"><li>evidence with value, baseline, z and provenance (observed, calculated, inferred, simulated) and the chart that proves it</li><li>alternatives that would explain the same signal (lubrication loss, tool imbalance, loose mount)</li><li>stated limitations, and the cheapest physical check that confirms or rules it out</li></ul>
  </div>
</div>
${table(["Alternative explanation for a bearing-like signal", "How the engine or the mistri rules it out"], [
  ["Lubrication loss", "Broadband rise in the resonance band without a clean BPFO line; grease check first"],
  ["Tool or holder imbalance", "Energy at 1× shaft speed, changes with the tool; moves to the imbalance hypothesis"],
  ["Loose or moved sensor", "Quality verdict, sudden step in every feature at once, change in spectrum shape"],
  ["Different job or load", "Operating-state baseline from the current clamp; Re-learn after a deliberate process change"],
], "tight")}`;
  return page({ part: PB, kicker: "B7 · Diagnosis", title: "Competing hypotheses and confidence", lede: "A single anomaly score cannot tell a mistri what to check. The diagnosis engine scores each fault family separately with physically motivated evidence and presents the winner with its runners-up.", body });
}

/* ---------------- B8 prognosis ---------------- */
function prognosisChart() {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const days = Array.from({ length: 28 }, (_, d) => d);
  const v = days.map((d) => (d < 12 ? 2.2 : 2.2 * Math.exp(0.12 * (d - 12))) * Math.exp((rnd() - 0.5) * 0.25));
  const fit = days.filter((d) => d >= 16);
  const xs = fit, ys = fit.map((d) => Math.log(v[d]));
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  let sxx = 0, sxy = 0; xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); });
  const b = sxy / sxx, a = my - b * mx;
  let sse = 0; xs.forEach((x, i) => (sse += (ys[i] - (a + b * x)) ** 2));
  const se = Math.sqrt(sse / (xs.length - 2) / sxx);
  const thr = 60, recent = (v[25] + v[26] + v[27]) / 3;
  const dl = (bb) => 27 + (Math.log(thr) - Math.log(recent)) / bb;
  const proj = (bb) => Array.from({ length: 40 }, (_, i) => 27 + i * 0.58).map((d) => [d, Math.min(100, recent * Math.exp(bb * (d - 27)))]);
  return { b, se, d: dl(b) - 27, lo: dl(b + 1.645 * se) - 27, hi: dl(b - 1.645 * se) - 27, svg: chart({
    w: 460, h: 440, xr: [0, 50], yr: [1, 100], logy: true, xt: [0, 10, 20, 30, 40, 50], yt: [1, 2, 5, 10, 20, 60, 100],
    series: [{ pts: proj(b + 1.645 * se), tone: "inspect", w: 1, dash: "3 3" }, { pts: proj(b - 1.645 * se), tone: "inspect", w: 1, dash: "3 3" }, { pts: proj(b), tone: "brass", w: 2 }, { pts: days.map((d) => [d, v[d]]), tone: "alu", w: 1.2, dots: true, r: 2.6 }],
    xl: "day", yl: "envelope ratio (log)",
    extra: (X, Y) => `<line x1="${X(0)}" x2="${X(50)}" y1="${Y(thr)}" y2="${Y(thr)}" stroke="${C.stop}" stroke-dasharray="6 4"/>` + label(X(1), Y(thr) - 4, "alarm level", { tone: C.stop, anchor: "start" }) + `<rect x="${X(16)}" y="${Y(100)}" width="${X(27) - X(16)}" height="${Y(1) - Y(100)}" fill="${C.brass}" opacity="0.06"/>` + label(X(21.5), Y(1.3), "fit window", { tone: C.brass }) + label(X(5), Y(3.6), "flat: no prognosis", { fs: 9.5 }),
  }) };
}
function prognosisPage() {
  const pr = prognosisChart();
  const body = `<div class="g2">
  <div>
    ${formula(String.raw`\ln v(t) = a + b\,t \quad\Rightarrow\quad \hat b = \frac{\sum (t_i-\bar t)(\ln v_i - \overline{\ln v})}{\sum (t_i - \bar t)^2}`, "Exponential growth fitted by least squares on the log of the defect feature.")}
    ${formula(String.raw`\text{SE}(\hat b) = \sqrt{\frac{\sum e_i^2/(n-2)}{\sum (t_i-\bar t)^2}},\qquad R^2 = 1 - \frac{\sum e_i^2}{\sum (\ln v_i - \overline{\ln v})^2}`, "")}
    ${formula(String.raw`t_{alarm} = \frac{\ln v_{alarm} - \ln \bar v_{last\,3}}{\hat b},\qquad [t_{lo}, t_{hi}] = \frac{\ln v_{alarm} - \ln \bar v}{\hat b \pm 1.645\,\text{SE}}`, "Anchored at the mean of the last three days, not one noisy day; 90 % slope band.")}
    ${formula(String.raw`\ln v = c + k \ln t \;\;(\text{power law}),\qquad t_{2\times} = \frac{\ln 2}{\hat b}`, "A slower alternative model; the band spans both models, so model disagreement widens it.")}
  </div>
  <div>
    ${fig(pr.svg, `Figure B9. Illustrative run: the fitted slope gives about ${pr.d.toFixed(0)} days to the alarm level (90 % band ${pr.lo.toFixed(0)}–${pr.hi.toFixed(0)} days). Synthetic data, shown to explain the method.`)}
    ${table(["Gate (refuse to predict when…)", "Diagnosis engine", "Server"], [
      ["history too short", "< 8 days", "< 8 windows"],
      ["no sustained rise", "never 2× start, or last 3 < 3× start", "slope ≤ 0"],
      ["fit too noisy", "R² < 0.60", "R² < 0.50"],
      ["horizon", "capped at 365 days", "14-day window"],
      ["alarm level", "simulated end-of-life", "median + 12 · 1.4826 · MAD"],
      ["uncertainty band", "slope ± 1.645 SE, two models", "days × (1 ± 2(1 − R²))"],
    ], "tight")}
  </div>
</div>
${note("Remaining-useful-life models need run-to-failure histories that a single shop does not have. Karkhana therefore gives a time-to-alarm range only when the trend is clean, says why when it refuses, and never shows a single precise date.", "Why a range, and why it often says nothing")}
<div class="g4 tight">${stat(pr.b.toFixed(3) + " /day", "fitted growth rate b")}${stat((Math.LN2 / pr.b).toFixed(1) + " days", "doubling time ln2 / b")}${stat("± " + (1.645 * pr.se).toFixed(3), "90 % slope band")}${stat(pr.lo.toFixed(0) + "–" + pr.hi.toFixed(0) + " d", "reported range", "b")}</div>
${p("Reading the band: the lower bound uses the steepest plausible growth and is the date to plan against; the upper bound uses the slowest and is the latest the repair can wait. When the two growth models disagree strongly, the band widens on its own, which is the honest signal that the forecast is weak.", "sm")}`;
  return page({ part: PB, kicker: "B8 · Prognosis", title: "Prognosis: time to the alarm level", lede: "Once a defect is growing, the useful question is how long until it must be fixed. The answer is a range from a fitted trend, gated so that the system stays silent when the data cannot support a forecast.", body });
}

/* ---------------- B9 economics ---------------- */
function tornado() {
  const base = 129900;
  const rows = [["Unplanned downtime 8 h → 72 h", 74900, 234900], ["Contribution ₹800 → ₹5,000 per hour", 78900, 204900], ["Secondary damage ₹0 → ₹80,000", 104900, 184900], ["Planned window overlaps production 0 → 100 %", 114900, 129900]];
  let s = "";
  const X = (v) => 330 + ((v - 50000) / 200000) * 640;
  s += `<line x1="${X(base)}" x2="${X(base)}" y1="8" y2="${30 + rows.length * 42}" stroke="${C.brass}" stroke-dasharray="4 3"/>`;
  s += label(X(base), 18, "base case ₹1,29,900", { tone: C.brass, fs: 9.5 });
  rows.forEach(([n, lo, hi], i) => {
    const y = 34 + i * 42;
    s += `<text x="320" y="${y + 15}" font-size="11" fill="${C.fg}" text-anchor="end">${n}</text>`;
    s += `<rect x="${X(Math.min(lo, hi))}" y="${y}" width="${X(Math.max(lo, hi)) - X(Math.min(lo, hi))}" height="22" rx="4" fill="${C.ok}" opacity="0.75"/>`;
    s += `<text x="${X(Math.min(lo, hi)) - 6}" y="${y + 15}" font-size="10" fill="${C.dim}" text-anchor="end" font-family="Geist Mono, monospace">₹${(Math.min(lo, hi) / 1000).toFixed(0)}k</text><text x="${X(Math.max(lo, hi)) + 6}" y="${y + 15}" font-size="10" fill="${C.dim}" font-family="Geist Mono, monospace">₹${(Math.max(lo, hi) / 1000).toFixed(0)}k</text>`;
  });
  s += `<line x1="${X(50000)}" x2="${X(250000)}" y1="${30 + rows.length * 42}" y2="${30 + rows.length * 42}" stroke="${C.faint}"/>`;
  [50000, 100000, 150000, 200000, 250000].forEach((v) => (s += `<text x="${X(v)}" y="${46 + rows.length * 42}" font-size="9.5" fill="${C.faint}" text-anchor="middle" font-family="Geist Mono, monospace">₹${v / 1000}k</text>`));
  return svg(1000, 60 + rows.length * 42, s);
}
function economics() {
  const body = `<div class="g2">
  <div>
    ${formula(String.raw`C_{plan} = P + L + H_p\,\omega\,c`, "Part, planned labour, and downtime only for the share ω of the planned window that overlaps production.")}
    ${formula(String.raw`C_{wait} = \pi P + \lambda L + H_u\,c + D + Q`, "Breakdown: express-part premium π, emergency labour factor λ, unplanned downtime H_u (including the wait for the part), collateral damage D, delivery penalty Q.")}
    ${formula(String.raw`\Delta = C_{wait} - C_{plan},\qquad \text{recommend}\ \begin{cases}\text{plan} & \Delta > 0\\ \text{wait} & \Delta \le 0\end{cases}`, "")}
    ${formula(String.raw`p^{*} = \frac{C_{plan}}{C_{wait}} = \frac{24{,}000}{1{,}53{,}900} = 15.6\,\%`, "Reading with uncertainty (derived): planning pays whenever the chance of failure before the next planned window exceeds p*.")}
  </div>
  <div>
    ${table(["Input (editable)", "Default", "Planned", "Breakdown"], [
      ["Bearing pair P", "₹18,000", "₹18,000", "× 1.35 = ₹24,300"],
      ["Labour L", "₹6,000", "₹6,000", "× 1.6 = ₹9,600"],
      ["Downtime", "6 h planned · 30 h unplanned", "6 × 0 × ₹2,500 = ₹0", "30 × ₹2,500 = ₹75,000"],
      ["Collateral damage D", "₹25,000", "–", "₹25,000"],
      ["Delivery penalty Q", "₹20,000", "–", "₹20,000"],
      ["<b>Total</b>", "", "<b>₹24,000</b>", "<b>₹1,53,900</b>"],
    ], "num")}
    <div class="g3 tight mt">${stat("₹1,29,900", "saved by planning", "g")}${stat("30 h", "production protected")}${stat("6.4×", "breakdown ÷ planned cost", "b")}</div>
  </div>
</div>
${h2("Sensitivity", "how the answer moves when each assumption swings across its plausible range")}
${fig(tornado(), "Figure B10. Tornado chart of Δ. Even at the pessimistic end of every range, planning stays at least ₹74,900 cheaper; with zero downtime cost it is still ₹54,900 cheaper, because express parts, emergency labour, damage and penalties alone exceed the planned cost.")}
${note("Every input is visible, defaulted to a stated assumption, and replaced by the owner's own numbers. The model is deliberately linear: an owner can check it with a calculator, which is what makes the recommendation trusted enough to approve.", "Why an explicit model and not a learned one")}
${table(["Chance the bearing fails before the next planned window", "10 %", "15.6 %", "30 %", "60 %"], [
  ["Expected cost of waiting, p × C_wait", "₹15,390", "₹24,000", "₹46,170", "₹92,340"],
  ["Cost of planning now", "₹24,000", "₹24,000", "₹24,000", "₹24,000"],
  ["Better choice", "wait", "either", "<b>plan</b>", "<b>plan</b>"],
], "num")}`;
  return page({ part: PB, kicker: "B9 · Economics", title: "Maintenance economics: plan or wait", lede: "Detection ends in a decision about money. The engine prices a planned repair against waiting for the breakdown, shows its arithmetic, and tests how robust the answer is.", body });
}

/* ---------------- B10 energy ---------------- */
function energyChart() {
  const rows = [["CNC-04", 15 * 0.46 * 12, 15 * 0.2 * 4, 0], ["CNC-03", 20 * 0.45 * 14, 20 * 0.18 * 2, 0], ["CNC-01", 15 * 0.42 * 13, 15 * 0.18 * 3, 0], ["CNC-02", 15 * 0.42 * 12.5, 15 * 0.18 * 3.5, 0], ["LATHE-05", 11 * 0.4 * 9, 11 * 0.16 * 6, 0], ["COMP-06", 22 * 0.62 * 16, 0, 60], ["Lighting", 96, 0, 0], ["Fans and AC", 48, 0, 0], ["Coolant pumps", 44.8, 0, 0]];
  let s = "";
  const X = (v) => 96 + (v / 320) * 300;
  rows.forEach(([n, a, b, c], i) => {
    const y = 8 + i * 30;
    s += `<text x="90" y="${y + 13}" font-size="10.5" fill="${C.fg}" text-anchor="end">${n}</text>`;
    s += `<rect x="${X(0)}" y="${y}" width="${X(a) - X(0)}" height="20" fill="${C.ok}" opacity="0.8" rx="2"/>`;
    if (b) s += `<rect x="${X(a)}" y="${y}" width="${X(a + b) - X(a)}" height="20" fill="${C.inspect}" opacity="0.85"/>`;
    if (c) s += `<rect x="${X(a + b)}" y="${y}" width="${X(a + b + c) - X(a + b)}" height="20" fill="${C.stop}" opacity="0.85"/>`;
    s += `<text x="${X(a + b + c) + 6}" y="${y + 13}" font-size="9.5" fill="${C.dim}" font-family="Geist Mono, monospace">${(a + b + c).toFixed(0)} kWh</text>`;
  });
  s += label(96, 288, "■ productive  ■ idle  ■ off-hours (leaks)", { tone: C.dim, fs: 10, anchor: "start" });
  return svg(470, 298, s);
}
function energy() {
  const body = `<div class="g3">
  <div>${h3("Machine state from current")}
  ${formula(String.raw`\begin{aligned}I_r &= \frac{P_r}{\sqrt3\,V\,\text{PF}}\\ &= \frac{11\,000}{\sqrt3 \cdot 415 \cdot 0.85} = 18.0\ \text{A}\end{aligned}`, "")}
  ${formula(String.raw`f = \frac{I_{rms}}{I_r},\quad \text{state} = \begin{cases}\text{off} & f < 0.08\\ \text{idle} & f < 0.25\\ \text{cutting} & \text{otherwise}\end{cases}`, "Thresholds per machine; debounce: cuts < 20 s count as idle bursts, idle blips < 10 s inside a cut stay cutting.")}</div>
  <div>${h3("Power, energy and demand")}
  ${formula(String.raw`P = \frac{\sqrt3\,V\,I\,\text{PF}}{1000}\ \text{kW},\quad S = \frac{\sqrt3\,V\,I}{1000}\ \text{kVA}`, "")}
  ${formula(String.raw`\begin{aligned}E &\mathrel{+}= P\cdot \min(\Delta t,\ 120\,\text{s})\\ D_{15} &= \operatorname{mean}_{15\,\text{min}} \textstyle\sum_m S_m\end{aligned}`, "Alert when D15 > 0.9 × contract (critical above 1.0), at most once per 30 min.")}</div>
  <div>${h3("OEE and carbon")}
  ${formula(String.raw`\begin{aligned}\text{OEE} &= A\cdot P\cdot Q\\ A &= t_{run}/t_{plan}\\ P &= \min(1,\ n\,t_{ideal}/t_{run})\\ Q &= (n - n_{rej})/n\end{aligned}`, "")}
  ${formula(String.raw`m_{\text{CO}_2} = 0.727\,E\ \ (\text{kg, kWh})`, "CEA grid emission factor 2023–24 (weighted average); editable per plant.")}</div>
</div>
<div class="g2">
  <div>${fig(energyChart(), "Figure B11. Daily energy of the six-machine demo plant by consumer (stated assumptions): 923 kWh/day, of which 816 productive, 47 idle and 60 in non-production hours.")}</div>
  <div>${table(["Worked example", "Value"], [
    ["Demand: contract 100 kVA, rate ₹350/kVA/month", "billed on max D15"],
    ["Coincident start of all loads", "68.5 kW → staggering lowers the billed peak"],
    ["Compressor leaks: 70 % of 7.5 kW × 8 h", "42 kWh/day · ₹1,00,800/yr"],
    ["Idle auto-off: 50 % of idle energy", "23.7 kWh/day · ₹56,772/yr"],
    ["OEE: A 0.875 · P 0.90 · Q 0.98", "77.2 %"],
    ["Carbon: 1,000 kWh", "727 kg CO₂"],
    ["Tariff · working days", "₹8/kWh · 300 days"],
  ], "num")}
  ${note("The same ₹489 current clamp that tells the vibration engine whether the machine is cutting also meters energy, running hours and OEE. One sensor, four products.", "One clamp, many answers")}</div>
</div>
<div class="g3">
  ${formula(String.raw`E_{part} = \frac{E_{day}}{n_{parts}} = \frac{94.8\ \text{kWh}}{120} = 0.79\ \text{kWh}`, "CNC-04 at the stated load profile and an assumed 120 parts a day.")}
  ${formula(String.raw`\text{CO}_2/\text{part} = 0.79 \times 0.727 = 0.57\ \text{kg}`, "The figure an exporter's buyer asks for under CBAM-style reporting.")}
  ${formula(String.raw`\Delta C = 10 \cdot 350 \cdot 12 = 42{,}000`, "Rupees a year saved by shaving 10 kVA off the billed 15-minute maximum at ₹350 per kVA per month.")}
</div>
<div class="g2">
  ${formula(String.raw`\text{Bill} = \sum_t E_t\,\tau_t + r_d \max_{\text{month}} D_{15} + \text{fixed}`, "Energy at the (time-of-day) tariff τ plus the demand charge on the month's highest 15-minute average.")}
  ${formula(String.raw`S = \frac{P}{\text{PF}}:\ \frac{100}{0.85} = 117.6 \to \frac{100}{0.95} = 105.3\ \text{kVA}`, "Correcting power factor from 0.85 to 0.95 cuts 12.3 kVA of billed demand, about ₹4,300 a month at ₹350/kVA.")}
</div>
<div class="g4 tight">${stat("923 kWh", "per day, demo plant")}${stat("88 %", "of it productive", "g")}${stat("₹1.58 L", "per year in two findings", "b")}${stat("671 kg", "CO₂ per day at 0.727")}</div>`;
  return page({ part: PB, kicker: "B10 · Energy", title: "Energy, OEE, demand and carbon", lede: "Electricity is a shop's second-largest cost and its carbon footprint. The current clamp turns into a meter, a stopwatch and a demand guard with four short formulas.", body });
}

export const pagesB = () => [acquisition(), spectral(), bearings(), envelopePage(), features(), stateMachine(), hypotheses(), prognosisPage(), economics(), energy()];
