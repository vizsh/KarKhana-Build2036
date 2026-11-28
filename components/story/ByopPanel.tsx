"use client";

import { useId, useMemo, useState } from "react";
import { ShareNetwork } from "@phosphor-icons/react";
import { decide, DEFAULT_DECISION, inr } from "@/lib/engine/decision";
import { energyModel } from "@/lib/energy";

type Shop = { machines: number; contribution: number; downH: number; incidents: number; tariff: number; demandRate: number };
type Result = { repair: number; demand: number; energy: number; month: number; year: number; hours: number };
const DEMO: Shop = { machines: 6, contribution: DEFAULT_DECISION.contributionPerH, downH: DEFAULT_DECISION.unplannedDowntimeH, incidents: 1, tariff: 8, demandRate: 350 };

/** The same engines, rerun with the visitor's own shop. Energy and demand scale with machine count from the demo plant. */
export function ByopPanel({ peakBad, peakGood }: { peakBad: number; peakGood: number }) {
  const [shop, setShop] = useState<Shop>(DEMO);
  const [busy, setBusy] = useState(false);
  const r = useMemo<Result>(() => {
    const d = decide({ ...DEFAULT_DECISION, contributionPerH: shop.contribution, unplannedDowntimeH: shop.downH });
    const scale = shop.machines / 6;
    const e = energyModel({ tariff: shop.tariff, solarKWhDay: 0, days: 300 });
    const ops = e.opportunities.filter((o) => o.id === "leak" || o.id === "idle");
    const repair = Math.max(0, d.breakdown.total - d.planned.total) * shop.incidents;
    const demand = (peakBad - peakGood) * scale * shop.demandRate;
    const energy = (ops.reduce((s, o) => s + o.rupeesYear, 0) / 12) * scale;
    const month = repair + demand + energy;
    return { repair, demand, energy, month, year: month * 12, hours: shop.downH * shop.incidents };
  }, [shop, peakBad, peakGood]);

  const set = (k: keyof Shop) => (v: number) => setShop((s) => ({ ...s, [k]: v }));

  const share = async () => {
    setBusy(true);
    try {
      const blob = await drawCard(shop, r);
      const file = new File([blob], "karkhana-result.png", { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Karkhana AI", text: `${inr(r.year)} a year back for a ${shop.machines}-machine shop` });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "karkhana-result.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      /* share cancelled */
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-8 grid grid-cols-1 gap-5 rounded-[18px] border border-white/[0.07] bg-[#0f1213] p-6 lg:grid-cols-[1.1fr_1fr]" aria-labelledby="byop-h">
      <div>
        <h2 id="byop-h" className="font-headline text-[24px] font-semibold tracking-[-0.02em] text-fg">
          Bring your own plant
        </h2>
        <p className="mt-1 max-w-[56ch] text-[13.5px] leading-snug text-fg-dim">Enter your shop. The repair model reruns with your numbers; energy and demand scale from the demo plant by machine count.</p>
        <div className="mt-5 grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
          <Num label="CNC machines" value={shop.machines} min={1} max={60} step={1} onChange={set("machines")} />
          <Num label="Contribution per machine-hour (₹)" value={shop.contribution} min={300} max={10000} step={100} onChange={set("contribution")} />
          <Num label="Hours down per breakdown" value={shop.downH} min={4} max={120} step={2} onChange={set("downH")} />
          <Num label="Breakdowns a month" value={shop.incidents} min={0} max={6} step={1} onChange={set("incidents")} />
          <Num label="Energy tariff (₹/kWh)" value={shop.tariff} min={4} max={16} step={0.5} onChange={set("tariff")} />
          <Num label="Demand charge (₹/kVA/month)" value={shop.demandRate} min={100} max={800} step={10} onChange={set("demandRate")} />
        </div>
        <button type="button" onClick={() => setShop(DEMO)} className="mt-4 text-[12.5px] text-fg-mute underline-offset-4 hover:text-fg hover:underline">
          Reset to Demo Plant 01
        </button>
      </div>

      <div className="flex flex-col justify-between rounded-[16px] border border-[#6fd39a]/25 bg-[#0d1511] p-6" aria-live="polite">
        <div>
          <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-fg-faint">Your shop, estimated</div>
          <div className="mt-2 font-headline text-[clamp(2.4rem,4vw,3.6rem)] font-semibold leading-none tracking-[-0.03em] text-[#6fd39a] tabular-nums">{inr(r.year)}</div>
          <div className="mt-1 text-[14px] text-fg-dim">a year back in the business ({inr(r.month)} a month)</div>
          <ul className="mt-5 space-y-1.5 text-[13.5px] text-fg-dim">
            <Row k="Planned repairs instead of breakdowns" v={inr(r.repair)} />
            <Row k="Lower demand charge" v={inr(r.demand)} />
            <Row k="Leaks and idle running fixed" v={inr(r.energy)} />
            <Row k="Unplanned hours avoided" v={`${r.hours} h / month`} />
          </ul>
        </div>
        <button type="button" onClick={share} disabled={busy} className="mt-6 inline-flex h-11 items-center justify-center gap-2 self-start rounded-full bg-paper px-5 text-[14px] font-semibold text-ink disabled:opacity-60">
          <ShareNetwork size={16} />
          Share this result
        </button>
      </div>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <li className="flex justify-between gap-4">
      <span>{k}</span>
      <span className="font-mono text-fg">{v}</span>
    </li>
  );
}

function Num({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[12.5px] text-fg-dim">
          {label}
        </label>
        <span className="font-mono text-[13px] tabular-nums text-fg">{value.toLocaleString("en-IN")}</span>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="mt-1.5 w-full accent-[#6fd39a]" />
    </div>
  );
}

/** A 1080x1350 result card, sized for WhatsApp and Instagram. */
async function drawCard(shop: Shop, r: Result): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#0d1511");
  bg.addColorStop(1, "#07090a");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * 0.8, 180, 0, W * 0.8, 180, 600);
  glow.addColorStop(0, "rgba(111,211,154,0.22)");
  glow.addColorStop(1, "rgba(111,211,154,0)");
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);
  const sans = "'Segoe UI', system-ui, -apple-system, sans-serif";
  const mono = "ui-monospace, 'Cascadia Mono', Consolas, monospace";
  g.fillStyle = "#c9a55a";
  g.font = `600 30px ${mono}`;
  g.fillText("KARKHANA AI", 90, 140);
  g.fillStyle = "#9aa3a0";
  g.font = `400 36px ${sans}`;
  g.fillText(`A ${shop.machines}-machine CNC shop, with Karkhana`, 90, 290);
  g.fillStyle = "#6fd39a";
  g.font = `700 150px ${sans}`;
  g.fillText(inr(r.year), 84, 450);
  g.fillStyle = "#f4f1e8";
  g.font = `500 44px ${sans}`;
  g.fillText("a year back in the business", 90, 520);
  const rows: [string, string][] = [
    ["Planned repairs, not breakdowns", `${inr(r.repair)}/mo`],
    ["Lower demand charge", `${inr(r.demand)}/mo`],
    ["Leaks and idle running fixed", `${inr(r.energy)}/mo`],
    ["Unplanned downtime avoided", `${r.hours} h/mo`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 700 + i * 120;
    g.fillStyle = "rgba(255,255,255,0.08)";
    g.fillRect(90, y - 70, W - 180, 2);
    g.fillStyle = "#c8cdca";
    g.font = `400 38px ${sans}`;
    g.fillText(k, 90, y);
    g.fillStyle = "#f4f1e8";
    g.font = `600 38px ${mono}`;
    g.textAlign = "right";
    g.fillText(v, W - 90, y);
    g.textAlign = "left";
  });
  g.fillStyle = "#6c7572";
  g.font = `400 28px ${sans}`;
  g.fillText("Simulated estimate from the prototype engines.", 90, H - 150);
  g.fillText("Clip-on sensors, digital twins, decisions in rupees", 90, H - 105);
  return new Promise((res) => c.toBlob((b) => res(b!), "image/png"));
}
