"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Tex } from "./Tex";

/** A frame clock for the principle animations (stops when the tab is hidden). */
function useClock() {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      setT((now - t0) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}

function Slider({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between text-[13px] text-fg-dim">
        <span>{label}</span>
        <span className="font-mono text-fg">
          {value.toLocaleString("en-IN")} {unit}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[#c9a55a]" aria-label={label} />
    </label>
  );
}

function Readout({ items }: { items: [string, string, string?][] }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {items.map(([k, v, tone]) => (
        <div key={k} className="rounded-[10px] bg-black/30 px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-fg-faint">{k}</div>
          <div className={clsx("mt-0.5 font-mono text-[16px] font-semibold", tone ?? "text-fg")}>{v}</div>
        </div>
      ))}
    </div>
  );
}

const wave = (n: number, f: (u: number) => number, w: number, h: number, mid: number) => {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    d += `${i ? "L" : "M"}${(u * w).toFixed(1)} ${(mid - f(u) * h).toFixed(1)} `;
  }
  return d;
};

/* ---------- IEPE accelerometer ---------- */
function Accelerometer() {
  const t = useClock();
  const [g, setG] = useState(0.3);
  const [impacts, setImpacts] = useState(true);
  const shake = Math.sin(t * 18) * Math.min(6, g * 3);
  const mv = 100 * g;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
      <svg viewBox="0 0 520 300" className="w-full rounded-[14px] bg-[#0b0f10]" role="img" aria-label="Piezoelectric accelerometer principle">
        <rect x="20" y="230" width="200" height="40" rx="6" fill="#2a3134" />
        <text x="120" y="290" textAnchor="middle" fill="#8d9592" fontSize="11">spindle housing (vibrating)</text>
        <g transform={`translate(0 ${shake})`}>
          <rect x="70" y="90" width="100" height="140" rx="10" fill="#3b4447" stroke="#5c676b" />
          <rect x="85" y="150" width="70" height="22" fill="#c9a55a" opacity={0.6 + 0.4 * Math.abs(Math.sin(t * 18))} />
          <text x="120" y="165" textAnchor="middle" fontSize="10" fill="#15191b" fontWeight="700">piezo crystal</text>
          <rect x="85" y="110" width="70" height="36" rx="4" fill="#5c676b" />
          <text x="120" y="132" textAnchor="middle" fontSize="10" fill="#e9ece9">seismic mass</text>
          {[0, 1, 2].map((i) => (
            <text key={i} x={92 + i * 24} y="190" fontSize="13" fill={Math.sin(t * 18) > 0 ? "#e0573b" : "#5aa6b5"} fontWeight="700">
              {Math.sin(t * 18) > 0 ? "+" : "−"}
            </text>
          ))}
          <polygon points="135,198 160,210 135,222" fill="#5fbf86" />
          <text x="120" y="216" textAnchor="end" fontSize="9" fill="#5fbf86">amp</text>
        </g>
        <path d="M170 210 C 220 210, 230 150, 270 150" stroke="#5fbf86" strokeWidth="2" fill="none" />
        <rect x="270" y="70" width="230" height="160" rx="10" fill="#111617" stroke="#2a3134" />
        <path d={wave(220, (u) => Math.sin(u * 40 + t * 6) * 0.4 + (impacts && (u * 7 + t * 0.8) % 1 < 0.04 ? 0.9 : 0), 230, Math.min(60, g * 60), 150)} transform="translate(270 0)" stroke="#e0c27e" strokeWidth="1.6" fill="none" />
        <text x="280" y="88" fontSize="10.5" fill="#8d9592">output voltage</text>
        <text x="490" y="224" textAnchor="end" fontSize="11" fill="#e0c27e" fontFamily="monospace">{mv.toFixed(0)} mV</text>
      </svg>
      <div className="space-y-4">
        <Slider label="Vibration at the housing" value={g} min={0} max={5} step={0.05} unit="g" onChange={setG} />
        <label className="flex items-center gap-2 text-[13px] text-fg-dim">
          <input type="checkbox" checked={impacts} onChange={(e) => setImpacts(e.target.checked)} className="accent-[#c9a55a]" /> Show bearing impacts (a spall)
        </label>
        <Readout items={[["Sensitivity", "100 mV/g"], ["Output", `${mv.toFixed(0)} mV`, "text-brass"], ["Bandwidth", "≈ 0.5 Hz – 10 kHz"]]} />
        <Tex tex={String.raw`V_{out} = S\cdot a = 100\ \tfrac{\text{mV}}{g}\times ${g.toFixed(2)}\,g = ${mv.toFixed(0)}\ \text{mV}`} block />
      </div>
    </div>
  );
}

/* ---------- Current transformer ---------- */
function Clamp() {
  const t = useClock();
  const [amps, setAmps] = useState(12);
  const N = 1800;
  const is = (amps / N) * 1000;
  const v = amps / 30;
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
      <svg viewBox="0 0 520 300" className="w-full rounded-[14px] bg-[#0b0f10]" role="img" aria-label="Current transformer principle">
        <rect x="150" y="0" width="16" height="300" fill="#b8733a" />
        <text x="174" y="20" fontSize="10.5" fill="#d99a2b">one phase wire</text>
        {[0, 1, 2, 3].map((i) => {
          const r = 40 + i * 22 + ((t * 30 * (amps / 30 + 0.2)) % 22);
          return <ellipse key={i} cx="158" cy="160" rx={r} ry={r * 0.32} fill="none" stroke="#5aa6b5" strokeOpacity={Math.max(0, 0.7 - i * 0.16) * Math.min(1, amps / 10)} />;
        })}
        <ellipse cx="158" cy="160" rx="62" ry="22" fill="none" stroke="#c9a55a" strokeWidth="10" />
        <text x="235" y="140" fontSize="10.5" fill="#c9a55a">split-core ring (1,800 turns)</text>
        <path d="M220 165 C 270 165, 270 230, 300 230" stroke="#c9a55a" strokeWidth="2" fill="none" />
        <rect x="300" y="200" width="200" height="80" rx="10" fill="#111617" stroke="#2a3134" />
        <path d={wave(200, (u) => Math.sin(u * 12 - t * 8), 200, Math.min(32, v * 32), 240)} transform="translate(300 0)" stroke="#5fbf86" strokeWidth="1.6" fill="none" />
        <text x="490" y="274" textAnchor="end" fontSize="11" fill="#5fbf86" fontFamily="monospace">{v.toFixed(2)} V</text>
        <text x="20" y="40" fontSize="11" fill="#8d9592">magnetic field of the</text>
        <text x="20" y="54" fontSize="11" fill="#8d9592">wire&apos;s AC current</text>
      </svg>
      <div className="space-y-4">
        <Slider label="Current in the phase wire" value={amps} min={0} max={30} step={0.5} unit="A" onChange={setAmps} />
        <Readout
          items={[
            ["Secondary current", `${is.toFixed(1)} mA`],
            ["Output (built-in burden)", `${v.toFixed(2)} V`, "text-[#5fbf86]"],
            ["Machine state", amps < 1 ? "Off" : amps < 6 ? "Idle" : "Cutting", amps < 1 ? "text-fg-faint" : amps < 6 ? "text-[#d99a2b]" : "text-[#5fbf86]"],
          ]}
        />
        <Tex tex={String.raw`I_s=\frac{I_p}{N}=\frac{${amps}}{1800}=${is.toFixed(1)}\,\text{mA}\qquad V_{out}=\frac{${amps}}{30}\times 1\,\text{V}=${v.toFixed(2)}\,\text{V}`} block />
      </div>
    </div>
  );
}

/* ---------- Thermocouple ---------- */
function Thermo() {
  const t = useClock();
  const [hot, setHot] = useState(62);
  const cold = 30;
  const mv = 0.041 * (hot - cold);
  const glow = Math.min(1, (hot - 20) / 100);
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
      <svg viewBox="0 0 520 300" className="w-full rounded-[14px] bg-[#0b0f10]" role="img" aria-label="Thermocouple principle">
        <circle cx="90" cy="150" r={30 + 6 * Math.sin(t * 3)} fill={`rgba(224,87,59,${0.15 + 0.5 * glow})`} />
        <circle cx="90" cy="150" r="7" fill="#e0c27e" />
        <text x="90" y="200" textAnchor="middle" fontSize="10.5" fill="#e0573b">hot junction · bearing</text>
        <path d="M97 146 L 330 110" stroke="#d99a2b" strokeWidth="4" />
        <path d="M97 154 L 330 190" stroke="#8fa7ad" strokeWidth="4" />
        <text x="200" y="112" fontSize="10.5" fill="#d99a2b">chromel (+)</text>
        <text x="200" y="200" fontSize="10.5" fill="#8fa7ad">alumel (−)</text>
        <rect x="330" y="90" width="160" height="120" rx="10" fill="#111617" stroke="#2a3134" />
        <text x="410" y="122" textAnchor="middle" fontSize="11" fill="#e9ece9">MAX31855</text>
        <text x="410" y="142" textAnchor="middle" fontSize="10" fill="#8d9592">cold junction {cold} °C</text>
        <text x="410" y="170" textAnchor="middle" fontSize="15" fill="#e0c27e" fontFamily="monospace">{mv.toFixed(2)} mV</text>
        <text x="410" y="194" textAnchor="middle" fontSize="11" fill="#5fbf86" fontFamily="monospace">→ {hot} °C</text>
      </svg>
      <div className="space-y-4">
        <Slider label="Bearing temperature" value={hot} min={20} max={120} step={1} unit="°C" onChange={setHot} />
        <Readout items={[["Seebeck coefficient", "≈ 41 µV/°C"], ["Junction voltage", `${mv.toFixed(2)} mV`, "text-brass"], ["STOP gate", hot > 60 ? "above 60 °C" : "below 60 °C", hot > 60 ? "text-[#e0573b]" : "text-[#5fbf86]"]]} />
        <Tex tex={String.raw`V\approx 41\,\tfrac{\mu V}{^\circ C}\times(${hot}-${cold})^\circ C=${mv.toFixed(2)}\,\text{mV}`} block />
      </div>
    </div>
  );
}

/* ---------- ESP32 sampling (Nyquist) ---------- */
function Sampling() {
  const [f, setF] = useState(795);
  const [fs, setFs] = useState(12800);
  const window = 6 / f; // show six cycles
  const n = Math.max(2, Math.floor(window * fs));
  const ok = f < fs / 2;
  const alias = ok ? f : Math.abs(f - Math.round(f / fs) * fs);
  const pts = Array.from({ length: Math.min(n, 400) + 1 }, (_, i) => (i * window) / Math.min(n, 400));
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.1fr_1fr]">
      <svg viewBox="0 0 520 300" className="w-full rounded-[14px] bg-[#0b0f10]" role="img" aria-label="Sampling and aliasing">
        <path d={wave(400, (u) => Math.sin(2 * Math.PI * 6 * u), 500, 90, 150)} transform="translate(10 0)" stroke="#3b4447" strokeWidth="1.5" fill="none" />
        <path d={pts.map((tt, i) => `${i ? "L" : "M"}${(10 + (tt / window) * 500).toFixed(1)} ${(150 - Math.sin(2 * Math.PI * f * tt) * 90).toFixed(1)}`).join(" ")} stroke={ok ? "#5fbf86" : "#e0573b"} strokeWidth="1.6" fill="none" />
        {pts.slice(0, 160).map((tt, i) => (
          <circle key={i} cx={10 + (tt / window) * 500} cy={150 - Math.sin(2 * Math.PI * f * tt) * 90} r="2.4" fill={ok ? "#e0c27e" : "#e0573b"} />
        ))}
        <text x="16" y="28" fontSize="11" fill="#8d9592">grey: the real {f} Hz signal · dots: what the ADC records</text>
        <text x="16" y="285" fontSize="11.5" fill={ok ? "#5fbf86" : "#e0573b"}>{ok ? "Captured correctly" : `Aliased: it looks like ${alias.toFixed(0)} Hz`}</text>
      </svg>
      <div className="space-y-4">
        <Slider label="Signal frequency" value={f} min={50} max={9000} step={5} unit="Hz" onChange={setF} />
        <div className="flex flex-wrap gap-2">
          {[
            [400, "Phone (400 Hz)"],
            [3200, "ADXL345 (3.2 kHz)"],
            [12800, "Karkhana node (12.8 kHz)"],
          ].map(([v, l]) => (
            <button key={v} type="button" onClick={() => setFs(Number(v))} className={clsx("rounded-full border px-3 py-1.5 text-[12.5px]", fs === v ? "border-brass bg-brass/15 text-fg" : "border-white/10 text-fg-dim")}>
              {l}
            </button>
          ))}
        </div>
        <Readout items={[["Sampling rate", `${fs.toLocaleString("en-IN")} Hz`], ["Nyquist limit", `${(fs / 2).toLocaleString("en-IN")} Hz`, ok ? "text-[#5fbf86]" : "text-[#e0573b]"], ["Window (16,384)", `${(16384 / fs).toFixed(2)} s`]]} />
        <Tex tex={String.raw`f_{max}=\frac{f_s}{2}=\frac{${fs}}{2}=${fs / 2}\ \text{Hz}`} block />
      </div>
    </div>
  );
}

const SENSORS = [
  {
    id: "accel", name: "Accelerometer", sub: "IEPE piezoelectric, 100 mV/g", C: Accelerometer,
    how: ["A small mass sits on a piezoelectric crystal inside the sensor.", "When the housing vibrates, the mass squeezes the crystal, which releases an electric charge proportional to acceleration.", "A built-in amplifier (IEPE) turns the charge into a voltage, powered by a constant current from the conditioner."],
    data: "Vibration in g, 12,800 times a second, in 1.28 s windows of 16,384 samples.",
    use: "FFT and envelope spectra, kurtosis, RMS, imbalance at 1× and 2× shaft speed, and the impact rate at BPFO that names a bearing fault.",
    mount: "Stud or strong magnet on the spindle nose housing, close to the front bearing, on bare flat metal.",
  },
  {
    id: "clamp", name: "Current clamp", sub: "SCT-013-030 split-core CT", C: Clamp,
    how: ["The machine's alternating current flowing in one phase wire creates a magnetic field around it.", "The clamp's ring concentrates that field through a coil of about 1,800 turns, which carries a current 1,800 times smaller.", "A built-in burden resistor turns that into a voltage: 1 V at 30 A."],
    data: "Motor current in amps, 2,000 times a second.",
    use: "Off / idle / cutting state for OEE, cycle counting, motor load, kW and kVA for the energy bill and the demand guard, and carbon per part.",
    mount: "Clipped around ONE phase conductor of the spindle drive in the cabinet. Around a whole cable the phases cancel to zero.",
  },
  {
    id: "thermo", name: "Thermocouple", sub: "K-type + MAX31855", C: Thermo,
    how: ["Two different metals (chromel and alumel) are welded together at the tip.", "A temperature difference between the tip and the other end produces a tiny voltage: the Seebeck effect, about 41 µV per °C.", "The MAX31855 chip measures its own temperature (the cold junction) and adds it back, giving true °C."],
    data: "Bearing housing temperature, once a second.",
    use: "Confirms severity: a bearing that is also heating up is progressing. Above 60 °C with strong evidence, the tag goes to STOP.",
    mount: "Ring or washer probe under a bolt near the front bearing.",
  },
  {
    id: "esp32", name: "ESP32 edge node", sub: "ADC, Wi-Fi, firmware", C: Sampling,
    how: ["The ESP32's 12-bit ADC converts 0–3.3 V into numbers from 0 to 4,095.", "The firmware samples the accelerometer at 12.8 kHz and the clamp at 2 kHz, paced by a microsecond timer.", "Each window is posted as JSON to /api/telemetry over the shop's Wi-Fi; the server runs the same DSP as the app."],
    data: "Windows of samples for every channel, every 10 seconds.",
    use: "Makes any machine connected without touching its controller. Must sample at least twice the highest frequency of interest (Nyquist).",
    mount: "Inside an IP54 box in the machine cabinet. Use ADC1 pins only: ADC2 does not work while Wi-Fi is on.",
  },
];

export function SensorLab() {
  const [id, setId] = useState("accel");
  const s = SENSORS.find((x) => x.id === id)!;
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {SENSORS.map((x) => (
          <button key={x.id} type="button" onClick={() => setId(x.id)} aria-pressed={id === x.id} className={clsx("rounded-[12px] border px-4 py-2.5 text-left", id === x.id ? "border-brass bg-brass/10" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]")}>
            <div className="font-headline text-[15px] font-semibold text-fg">{x.name}</div>
            <div className="font-mono text-[11px] text-fg-faint">{x.sub}</div>
          </button>
        ))}
      </div>
      <div className="mt-5 rounded-[18px] border border-white/[0.08] bg-white/[0.02] p-5">
        <s.C />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-brass">How it works</h4>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed text-fg-dim">
              {s.how.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ol>
          </div>
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-brass">Data it gives</h4>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-dim">{s.data}</p>
            <h4 className="mt-4 font-mono text-[11px] uppercase tracking-[0.1em] text-brass">Mounting</h4>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-dim">{s.mount}</p>
          </div>
          <div>
            <h4 className="font-mono text-[11px] uppercase tracking-[0.1em] text-brass">How Karkhana uses it</h4>
            <p className="mt-2 text-[14px] leading-relaxed text-fg-dim">{s.use}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
