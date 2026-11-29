/*
  Records the "real data path" proof clip: a simulated ESP32 posts real CWRU bearing recordings to
  the authenticated device API, and the app learns, escalates, alerts and drafts a job, live.
  Needs a running server (BASELINE_WINDOWS=8 npx next start -p 3200) and ffmpeg on PATH.

    npx tsx scripts/record-proof.mts http://localhost:3200
*/
import { chromium, type Page } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, renameSync, rmSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:3200";
const tmp = "tmp-proof-video";
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });

const card = (title: string, sub: string, lines: string[]) => `<html><body style="margin:0;height:100vh;display:grid;place-items:center;background:radial-gradient(80% 60% at 70% 20%,rgba(185,155,112,.18),transparent),#181b1c;font-family:Segoe UI,system-ui,sans-serif;color:#e5e1d4">
<div style="max-width:1050px;padding:0 60px"><div style="font:600 15px Consolas,monospace;letter-spacing:.2em;color:#b99b70;text-transform:uppercase">Karkhana AI · proof of the real data path</div>
<h1 style="font-size:64px;line-height:1.02;letter-spacing:-.03em;margin:18px 0 14px">${title}</h1><p style="font-size:24px;color:#a8a69d;margin:0 0 26px">${sub}</p>
${lines.map((l) => `<div style="font:18px Consolas,monospace;color:#e5e1d4;padding:7px 0;border-top:1px solid rgba(229,225,212,.12)">${l}</div>`).join("")}</div></body></html>`;

async function caption(page: Page, text: string, sub = "") {
  await page.evaluate(([t, s]) => {
    let el = document.getElementById("proof-cap");
    if (!el) {
      el = document.createElement("div");
      el.id = "proof-cap";
      el.style.cssText = "position:fixed;left:24px;bottom:24px;z-index:2147483647;max-width:760px;padding:14px 18px;border-radius:14px;background:rgba(16,19,20,.94);border:1px solid rgba(185,155,112,.6);box-shadow:0 20px 40px rgba(0,0,0,.5);font-family:Segoe UI,system-ui,sans-serif;color:#e5e1d4";
      document.body.appendChild(el);
    }
    el.innerHTML = `<div style="font:600 11px Consolas,monospace;letter-spacing:.16em;color:#b99b70;text-transform:uppercase">Simulated ESP32 · real CWRU bearing data · authenticated ingest</div><div style="font-size:19px;font-weight:600;margin-top:6px">${t}</div>${s ? `<div style="font:13px Consolas,monospace;color:#a8a69d;margin-top:4px">${s}</div>` : ""}`;
  }, [text, sub]);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, recordVideo: { dir: tmp, size: { width: 1440, height: 900 } } });
const page = await ctx.newPage();

await page.setContent(card("A machine goes from healthy to STOP, live.", "No hardware was attached for this recording, so a simulated ESP32 stands in for the edge node.", [
  "Device: simulated ESP32 (scripts/device-sim.ts), same JSON batches as the firmware",
  "Data: real CWRU bearing recordings, healthy then an outer-race fault blended in",
  "Path: POST /api/v1/ingest with a device key → server DSP → baseline → tag → alert → job",
  "Baseline: learned from 8 windows for this recording (30 in production)",
]));
await page.waitForTimeout(6000);

await page.goto(`${base}/machines`, { waitUntil: "networkidle" });
await page.waitForTimeout(2500);
const key: string = await page.evaluate(async () => {
  await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role: "owner", pin: "2036", name: "Owner (demo)" }) });
  const r = await fetch("/api/v1/devices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ machineId: "cnc-04", name: "esp32-cnc04 (simulated)" }) });
  return (await r.json()).key;
});
await page.reload({ waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await page.getByText("CNC-04", { exact: true }).first().click();
await page.waitForTimeout(1200);
await caption(page, "A device key is created for CNC-04 and the node starts sending", "every window: vibration 12 kHz · spindle current · bearing temperature");
await page.waitForTimeout(3000);

await new Promise<void>((resolve) => {
  const sim = spawn(process.execPath, ["--import", "tsx", "scripts/device-sim.ts", "--url", base, "--key", key, "--scenario", "degrade", "--healthy", "11", "--ramp", "6", "--every", "1.6", "--count", "24"], { stdio: ["ignore", "pipe", "inherit"] });
  let buf = "";
  sim.stdout.on("data", (d) => {
    buf += d.toString();
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const l of lines) {
      const m = l.match(/#\s*(\d+) \d+ fault\s+(\d+)% · env ([\d.?]+)× · (\w+) · tag (\w+) \(([\d.]*)\) baseline ([\d/]*)/);
      if (!m) continue;
      const [, n, fault, env, state, tag, strength, bl] = m;
      const head = tag === "learning" ? `Learning this machine's normal: window ${bl}` : tag === "ok" ? "Baseline learned. Healthy bearing: tag OK" : `Tag ${tag.toUpperCase()}: bearing evidence strength ${strength}`;
      void caption(page, head, `window #${n} · fault blended in ${fault}% · envelope at BPFO ${env}× the noise floor · machine ${state}`).catch(() => {});
    }
  });
  sim.on("exit", () => resolve());
});
await page.waitForTimeout(3000);

await page.goto(`${base}/alerts`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await caption(page, "The escalations raised alerts, and the owner is asked on WhatsApp when it is configured", "alerts carry the evidence: envelope ratio, z-score, kurtosis");
await page.waitForTimeout(5000);
await page.goto(`${base}/jobs`, { waitUntil: "networkidle" });
await page.waitForTimeout(1500);
await caption(page, "A priced work order was drafted for the owner to approve", "plan-or-wait cost model · checklist · spares · reliability");
await page.waitForTimeout(5500);

await page.setContent(card("To repeat this with a real sensor:", "Wire the kit in docs/hardware, flash the firmware with a device key, and the same path runs unchanged.", [
  "npm run sim -- --url https://karkhanabuild2036.vercel.app --key <device key> --scenario degrade",
  "Firmware: firmware/esp32-karkhana/esp32-karkhana.ino (v2: device key, offline queue, OTA)",
  "Shot list for a physical clip: docs/hardware/README.md, section 6",
]));
await page.waitForTimeout(5000);
await ctx.close();
await browser.close();

const webm = readdirSync(tmp).find((f) => f.endsWith(".webm"))!;
renameSync(`${tmp}/${webm}`, `${tmp}/raw.webm`);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", `${tmp}/raw.webm`, "-vf", "fps=30,scale=1440:-2", "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "public/film/real-data-path-proof.mp4"]);
rmSync(tmp, { recursive: true, force: true });
console.log("wrote public/film/real-data-path-proof.mp4");
