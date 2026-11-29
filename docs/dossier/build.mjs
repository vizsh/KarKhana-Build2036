// Builds the technical dossier: HTML (docs/dossier/dossier.html) and PDF.
// Run from the repository root:  npx tsx docs/dossier/build.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { C } from "./lib.mjs";
import { pagesA } from "./pages-a.mjs";
import { pagesB } from "./pages-b.mjs";
import { pagesC, pagesD } from "./pages-c.mjs";

const out = resolve("docs/dossier");
const katexDir = resolve("node_modules/katex/dist");
const katexCss = readFileSync(`${katexDir}/katex.min.css`, "utf8").replace(/url\(fonts\//g, `url(${pathToFileURL(katexDir).href}/fonts/`);

const css = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #0f1112; }
body { font-family: Geist, system-ui, sans-serif; color: ${C.fg}; font-size: 9.3pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 210mm; height: 297mm; padding: 9mm 12mm 8mm; background: radial-gradient(120% 60% at 100% 0%, rgba(185,155,112,0.07), transparent 55%), ${C.bg}; position: relative; overflow: hidden; display: flex; flex-direction: column; page-break-after: always; break-after: page; }
.run { display: flex; justify-content: space-between; align-items: center; font: 500 6.8pt "Geist Mono", monospace; letter-spacing: .14em; text-transform: uppercase; color: ${C.faint}; padding-bottom: 2.2mm; border-bottom: 1px solid ${C.line}; }
.mark { font: 700 8pt "Barlow Condensed", Geist, sans-serif; letter-spacing: .32em; color: ${C.fg}; }
.mark b { color: ${C.brass}; margin-left: .35em; }
.pn { color: ${C.brass}; font-weight: 700; }
.content { flex: 1; padding-top: 4mm; display: flex; flex-direction: column; gap: 3mm; min-height: 0; }
.foot { display: flex; justify-content: space-between; font: 6.6pt "Geist Mono", monospace; color: ${C.faint}; letter-spacing: .06em; padding-top: 2mm; border-top: 1px solid ${C.line}; }
.kicker { font: 600 7pt "Geist Mono", monospace; letter-spacing: .16em; text-transform: uppercase; color: ${C.brass}; }
h1 { font-weight: 650; font-size: 24pt; line-height: 1.02; letter-spacing: -.025em; margin: -1.2mm 0 0; color: ${C.fg}; }
.lede { font-size: 10.4pt; color: ${C.dim}; margin: 0; max-width: 168mm; line-height: 1.45; }
h2 { font-size: 12pt; font-weight: 650; letter-spacing: -.01em; margin: 1mm 0 1.6mm; color: ${C.fg}; display: flex; gap: 2.5mm; align-items: baseline; flex-wrap: wrap; }
h2 span { font: 400 7pt "Geist Mono", monospace; color: ${C.faint}; letter-spacing: .02em; }
h3 { font-size: 9.8pt; font-weight: 650; margin: 1.2mm 0 1mm; color: ${C.fg}; }
p { margin: 0 0 1.6mm; color: ${C.dim}; }
p.sm, .sm { font-size: 8.5pt; }
.dim { color: ${C.faint} !important; }
.mt { margin-top: 2.5mm; }
.g2, .g3, .g4 { display: grid; gap: 4mm; }
.g2 { grid-template-columns: 1fr 1fr; } .g3 { grid-template-columns: repeat(3, 1fr); } .g4 { grid-template-columns: repeat(4, 1fr); }
.tight { gap: 2.5mm; }
.g2 > *, .g3 > *, .g4 > * { min-width: 0; }
.gap-l { gap: 7mm; }
.card { background: linear-gradient(180deg, #22272880, #1e222380); border: 1px solid ${C.line}; border-radius: 2.4mm; padding: 2.6mm 3mm; }
.card h3 { margin-top: 0; color: ${C.brass}; font-size: 8.4pt; }
.card p { margin: 0; font-size: 8.7pt; }
.card .k { font: 600 6.6pt "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: ${C.faint}; }
.card .katex-display { margin: 1mm 0 0; }
.stat { background: linear-gradient(180deg, #232829, #1d2122); border: 1px solid ${C.line}; border-radius: 2.4mm; padding: 2.4mm 3mm; }
.stat .v { font-weight: 650; font-size: 15.5pt; letter-spacing: -.02em; color: ${C.fg}; line-height: 1.1; }
.stat .l { font-size: 7.6pt; color: ${C.dim}; margin-top: .6mm; line-height: 1.3; }
.stat.b .v { color: ${C.brass}; } .stat.g .v { color: ${C.ok}; }
.note { border: 1px solid rgba(185,155,112,.28); background: rgba(185,155,112,.06); border-radius: 2.4mm; padding: 2.6mm 3.2mm; font-size: 8.6pt; color: ${C.dim}; }
.note b { display: block; font: 600 6.8pt "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: ${C.brass}; margin-bottom: .8mm; }
.formula { background: #141718; border: 1px solid ${C.line}; border-left: 2px solid ${C.brass}; border-radius: 2mm; padding: 1.2mm 3mm 1.6mm; margin-bottom: 2mm; }
.formula .katex-display { margin: .8mm 0; overflow: hidden; }
.formula .katex { font-size: 1.12em; color: ${C.fg}; }
.fcap { font-size: 7.9pt; color: ${C.faint}; line-height: 1.35; }
.katex { color: ${C.fg}; }
table { width: 100%; border-collapse: collapse; font-size: 8.3pt; margin-bottom: 2mm; }
th { text-align: left; font: 600 6.6pt "Geist Mono", monospace; letter-spacing: .08em; text-transform: uppercase; color: ${C.brass}; padding: 1.4mm 1.6mm; border-bottom: 1px solid rgba(185,155,112,.35); background: rgba(185,155,112,.05); }
td { padding: 1.25mm 1.6mm; border-bottom: 1px solid ${C.line}; color: ${C.dim}; vertical-align: top; }
td:first-child { color: ${C.fg}; }
table.num td:not(:first-child) { font-family: "Geist Mono", monospace; font-size: 8pt; }
table.tight td { padding: 1mm 1.5mm; }
table.tech td:first-child { font-weight: 600; white-space: nowrap; }
table.tech td:nth-child(2) { color: ${C.fg}; }
table.env code { font: 6.8pt "Geist Mono", monospace; color: ${C.signal}; }
table .katex { font-size: .95em; }
.pill { display: inline-block; font: 700 6.2pt "Geist Mono", monospace; letter-spacing: .1em; text-transform: uppercase; padding: .5mm 1.6mm; border-radius: 10mm; border: 1px solid ${C.faint}; color: ${C.dim}; white-space: nowrap; }
.pill.ok { color: ${C.ok}; border-color: ${C.ok}; } .pill.inspect { color: ${C.inspect}; border-color: ${C.inspect}; } .pill.stop { color: ${C.stop}; border-color: ${C.stop}; }
figure { margin: 0; }
figcaption { font-size: 7.7pt; color: ${C.faint}; margin-top: 1.2mm; line-height: 1.35; }
svg.dg { width: 100%; height: auto; display: block; background: #15181980; border: 1px solid ${C.line}; border-radius: 2.4mm; font-family: Geist, sans-serif; }
.shot img { width: 100%; display: block; border-radius: 2mm; border: 1px solid ${C.line}; }
.shots { display: grid; grid-template-columns: 1fr 1fr; gap: 3.5mm; }
.shots .wide { grid-column: 1 / -1; }
.shots .wide img { height: 74mm; object-fit: cover; object-position: top; }
.shots figure:not(.wide) img { height: 37mm; object-fit: cover; object-position: top left; }
ul.ticks { margin: 0; padding: 0; list-style: none; }
ul.ticks li { position: relative; padding-left: 4.5mm; margin-bottom: 2mm; color: ${C.dim}; }
ul.ticks li::before { content: ""; position: absolute; left: 0; top: 1.5mm; width: 2mm; height: 2mm; border-radius: .5mm; background: ${C.brass}; opacity: .8; }
ul.ticks li b { color: ${C.fg}; }
ol.steps { margin: 0; padding: 0; list-style: none; counter-reset: s; }
ol.steps li { counter-increment: s; position: relative; padding: 2.2mm 2.8mm 2.2mm 10.5mm; margin-bottom: 2mm; background: #1f2324; border: 1px solid ${C.line}; border-radius: 2mm; color: ${C.dim}; font-size: 8.7pt; }
ol.steps li::before { content: counter(s); position: absolute; left: 2.4mm; top: 1.8mm; width: 5mm; height: 5mm; border-radius: 50%; background: ${C.brass}; color: ${C.bg}; font: 700 7pt Geist, sans-serif; display: grid; place-items: center; }
ol.steps.cal li::before { background: ${C.signal}; }
ol.steps li b { color: ${C.fg}; display: block; }
pre.code { margin: 0 0 2mm; background: #111314; border: 1px solid ${C.line}; border-radius: 2mm; padding: 3mm 3.2mm; font: 8pt/1.6 "Geist Mono", monospace; color: ${C.fg}; white-space: pre-wrap; }
pre.code .c { color: ${C.faint}; }
/* toc */
.toc-part { margin-bottom: 4mm; }
.toc-h { font-size: 10pt; font-weight: 650; color: ${C.fg}; display: flex; align-items: center; gap: 2.5mm; margin-bottom: 1.5mm; }
.toc-h b { width: 6mm; height: 6mm; border-radius: 1.4mm; background: ${C.brass}; color: ${C.bg}; display: grid; place-items: center; font-size: 9pt; }
.toc-i { display: flex; align-items: baseline; gap: 2mm; font-size: 9.2pt; color: ${C.dim}; padding: .9mm 0 .9mm 8.5mm; }
.toc-i i { flex: 1; border-bottom: 1px dotted ${C.faint}; opacity: .5; }
.toc-i span:last-child { font-family: "Geist Mono", monospace; color: ${C.brass}; }
/* confusion */
.cm { background: #1d2122; border: 1px solid ${C.line}; border-radius: 2.4mm; padding: 2.4mm 3mm; }
.cm-t { font-size: 8.8pt; font-weight: 600; color: ${C.fg}; margin-bottom: 1.5mm; min-height: 7mm; }
table.cmt { margin: 0; }
table.cmt th { font-size: 6pt; padding: 1mm; text-align: center; }
table.cmt td { text-align: center; font: 600 8.5pt "Geist Mono", monospace; color: ${C.fg}; padding: 1.4mm; border: 1px solid ${C.line}; }
.cm-s { font-size: 7.2pt; color: ${C.dim}; margin-top: 1.6mm; } .cm-s b { color: ${C.ok}; font-size: 9pt; }
/* comparison */
table.cmp th { font-size: 6.6pt; vertical-align: bottom; }
table.cmp th.best { color: ${C.bg}; background: ${C.brass}; }
table.cmp td { font-size: 8pt; padding: 1.5mm 1.6mm; }
table.cmp td.best { color: ${C.fg}; background: rgba(185,155,112,.1); font-weight: 600; }
table.cmp td.bad { color: ${C.faint}; }
/* cover */
.cover { padding: 0; }
.cv-top { position: absolute; top: 9mm; left: 12mm; right: 12mm; z-index: 3; display: flex; justify-content: space-between; font: 500 7pt "Geist Mono", monospace; letter-spacing: .14em; text-transform: uppercase; color: ${C.dim}; }
.cv-top .mark { font-size: 11pt; }
.cv-hero { position: relative; height: 168mm; overflow: hidden; }
.cv-hero img { width: 100%; height: 100%; object-fit: cover; object-position: center 50%; filter: saturate(.9) contrast(1.05); }
.cv-fade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(24,27,28,.92) 0%, rgba(24,27,28,.35) 12%, rgba(24,27,28,.05) 30%, rgba(24,27,28,.2) 60%, ${C.bg} 100%); }
.cv-body { padding: 0 12mm 10mm; margin-top: -14mm; position: relative; z-index: 2; display: flex; flex-direction: column; gap: 4.5mm; }
.cv-title { font-size: 34pt; line-height: 1.0; letter-spacing: -.035em; margin: 0; max-width: 180mm; }
.cv-title em { font-style: normal; color: ${C.brass}; }
.cv-lede { font-size: 10.5pt; color: ${C.dim}; max-width: 165mm; margin: 0; line-height: 1.45; }
.cv-stats { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2.5mm; }
.cv-stats .stat .v { font-size: 15pt; }
.cv-map { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2.5mm; }
.cv-map div { border-top: 2px solid ${C.brass}; padding-top: 2mm; font-size: 7.6pt; color: ${C.dim}; line-height: 1.4; }
.cv-stack { display:flex; flex-wrap:wrap; gap:2mm; margin-top:1mm; }
.cv-stack span { font: 500 7.4pt "Geist Mono", monospace; color:${C.dim}; border:1px solid ${C.line}; border-radius:10mm; padding:1mm 2.6mm; background:#1d2122; }
.cv-map b { font: 700 16pt Geist, sans-serif; color: ${C.brass}; display: block; line-height: 1; }
.cv-map span { display: block; color: ${C.fg}; font-weight: 600; font-size: 9pt; margin: 1mm 0 .6mm; }
${katexCss}
.katex { font-size: 1.04em; }
`;

const pages = [...pagesA(), ...pagesB(), ...pagesC(), ...pagesD()];
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Karkhana AI · Technical dossier</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@300..800&family=Geist+Mono:wght@400..700&family=Barlow+Condensed:wght@600;700&display=block" rel="stylesheet">
<style>${css}</style></head><body>${pages.join("\n")}</body></html>`;
writeFileSync(`${out}/dossier.html`, html);

const browser = await chromium.launch();
const pg = await browser.newPage({ viewport: { width: 794, height: 1123 } });
await pg.goto(pathToFileURL(`${out}/dossier.html`).href, { waitUntil: "networkidle" });
await pg.evaluate(() => document.fonts.ready);
// shrink any display formula wider than its column so nothing is clipped
const fitted = await pg.evaluate(() => {
  let n = 0;
  for (const d of document.querySelectorAll(".katex-display")) {
    const k = d.querySelector(".katex");
    const avail = d.clientWidth;
    d.style.overflow = "visible";
    k.style.display = "inline-block";
    const need = k.getBoundingClientRect().width;
    if (need > avail - 2) {
      const fs = parseFloat(getComputedStyle(k).fontSize);
      k.style.fontSize = `${(fs * (avail - 4)) / need}px`;
      n++;
    }
    k.style.display = "";
    d.style.overflow = "";
  }
  return n;
});
console.log("formulas fitted:", fitted);
const over = await pg.evaluate(() => [...document.querySelectorAll(".page")].map((p, i) => { const c = p.querySelector(".content"); if (!c) return null; const kids = [...c.children]; const bottom = Math.max(...kids.map((k) => k.getBoundingClientRect().bottom)); const lim = c.getBoundingClientRect().bottom; return { page: i + 1, spare: Math.round(lim - bottom) }; }).filter(Boolean));
console.log("pages:", pages.length);
console.log(over.map((o) => `${o.page}:${o.spare}`).join("  "));
if (process.argv.includes("--shots")) {
  for (let i = 0; i < pages.length; i++) {
    const el = (await pg.$$(".page"))[i];
    await el.screenshot({ path: `${process.env.SHOTDIR}/p${String(i + 1).padStart(2, "0")}.png` });
  }
}
await pg.pdf({ path: `${out}/Karkhana-AI-Technical-Dossier.pdf`, format: "A4", printBackground: true, preferCSSPageSize: true });
await browser.close();
console.log("pdf written");
