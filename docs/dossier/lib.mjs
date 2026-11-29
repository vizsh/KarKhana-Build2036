// Shared helpers for the technical dossier: page frame, maths, components and SVG primitives.
import katex from "katex";

export const C = {
  bg: "#181b1c", ink: "#1c1f20", card: "#202425", card2: "#252a2b", line: "rgba(229,225,212,0.09)",
  fg: "#e5e1d4", dim: "#a8a69d", faint: "#7c7c75", brass: "#b99b70", brassLo: "#8c7350",
  ok: "#9aae90", inspect: "#db8d69", stop: "#c46b5a", signal: "#b9d0cb", steel: "#3a4041", alu: "#c8c5b9",
};

/** inline maths */
export const m = (s) => katex.renderToString(s, { throwOnError: true, output: "html" });
/** display maths */
export const M = (s) => katex.renderToString(s, { throwOnError: true, displayMode: true, output: "html" });

let pageNo = 0;
export const resetPages = () => (pageNo = 0);
export const bump = () => (pageNo += 1);

/** One A4 page. part: running header, kicker: small label above the title. */
export function page({ part = "", kicker = "", title = "", lede = "", body = "", cls = "" }) {
  pageNo += 1;
  return `<section class="page ${cls}">
  <header class="run"><span class="mark">KARKHANA<b>AI</b></span><span>${part}</span><span class="pn">${String(pageNo).padStart(2, "0")}</span></header>
  <div class="content">
    ${kicker ? `<div class="kicker">${kicker}</div>` : ""}
    ${title ? `<h1>${title}</h1>` : ""}
    ${lede ? `<p class="lede">${lede}</p>` : ""}
    ${body}
  </div>
  <footer class="foot"><span>Technical dossier · system, mathematics, setup and evidence</span><span>github.com/vizsh/KarKhana-Build2036</span></footer>
</section>`;
}

export const card = (inner, cls = "") => `<div class="card ${cls}">${inner}</div>`;
export const h2 = (t, sub = "") => `<h2>${t}${sub ? `<span>${sub}</span>` : ""}</h2>`;
export const h3 = (t) => `<h3>${t}</h3>`;
export const p = (t, cls = "") => `<p class="${cls}">${t}</p>`;
export const note = (t, label = "Why it is built this way") => `<div class="note"><b>${label}</b>${t}</div>`;
export const formula = (tex, caption = "", side = "") =>
  `<div class="formula"><div class="fx">${M(tex)}</div>${caption ? `<div class="fcap">${caption}</div>` : ""}${side ? `<div class="fside">${side}</div>` : ""}</div>`;
export const stat = (v, l, tone = "") => `<div class="stat ${tone}"><div class="v">${v}</div><div class="l">${l}</div></div>`;
export const pill = (t, tone = "") => `<span class="pill ${tone}">${t}</span>`;
export const fig = (inner, cap, cls = "") => `<figure class="${cls}">${inner}${cap ? `<figcaption>${cap}</figcaption>` : ""}</figure>`;
export const img = (src, cap, cls = "") => fig(`<img src="img/${src}" />`, cap, `shot ${cls}`);

export function table(head, rows, cls = "") {
  return `<table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

/* ---------------- SVG primitives ---------------- */
export const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
export function svg(w, h, inner, cls = "") {
  return `<svg class="dg ${cls}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">
<defs>
  <marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.alu}"/></marker>
  <marker id="arB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.brass}"/></marker>
  <marker id="arR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.stop}"/></marker>
  <marker id="arG" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.ok}"/></marker>
  <marker id="arS" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${C.signal}"/></marker>
  <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="rgba(229,225,212,0.035)" stroke-width="1"/></pattern>
  <linearGradient id="gb" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#262b2c"/><stop offset="1" stop-color="#1e2223"/></linearGradient>
</defs>
<rect width="${w}" height="${h}" fill="url(#grid)"/>
${inner}</svg>`;
}
const TONE = { brass: C.brass, ok: C.ok, inspect: C.inspect, stop: C.stop, signal: C.signal, alu: C.alu, dim: C.faint };
/** box with title and optional sub lines */
export function box(x, y, w, h, title, sub = [], tone = "alu", opts = {}) {
  const col = TONE[tone] ?? tone;
  const subs = (Array.isArray(sub) ? sub : [sub]).filter(Boolean);
  const ty = opts.center ? y + h / 2 - (subs.length * 13) / 2 + 4 : y + 19;
  const tx = opts.center ? x + w / 2 : x + 10;
  const anchor = opts.center ? "middle" : "start";
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${opts.rx ?? 7}" fill="${opts.fill ?? "url(#gb)"}" stroke="${col}" stroke-opacity="${opts.so ?? 0.55}" stroke-width="${opts.sw ?? 1.2}" ${opts.dash ? `stroke-dasharray="${opts.dash}"` : ""}/>
<rect x="${x}" y="${y}" width="3" height="${h}" rx="1.5" fill="${col}" opacity="${opts.bar === false ? 0 : 0.9}"/>
<text x="${tx}" y="${ty}" font-size="${opts.fs ?? 13}" font-weight="600" fill="${C.fg}" text-anchor="${anchor}">${esc(title)}</text>
${subs.map((s, i) => `<text x="${tx}" y="${ty + 15 + i * 13}" font-size="${opts.sfs ?? 10.5}" fill="${C.dim}" font-family="Geist Mono, monospace" text-anchor="${anchor}">${esc(s)}</text>`).join("")}</g>`;
}
/** labelled lane / group frame */
export function lane(x, y, w, h, label, tone = "dim") {
  const col = TONE[tone] ?? tone;
  return `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="rgba(255,255,255,0.018)" stroke="${col}" stroke-opacity="0.35" stroke-dasharray="4 4"/>
<text x="${x + 10}" y="${y + 15}" font-size="10" letter-spacing="1.6" fill="${col}" font-family="Geist Mono, monospace">${esc(label.toUpperCase())}</text></g>`;
}
/** arrow along a path; d is an SVG path string */
export function arrow(d, tone = "alu", opts = {}) {
  const col = TONE[tone] ?? tone;
  const mk = { alu: "ar", brass: "arB", stop: "arR", ok: "arG", signal: "arS" }[tone] ?? "ar";
  return `<path d="${d}" fill="none" stroke="${col}" stroke-width="${opts.w ?? 1.4}" stroke-opacity="${opts.o ?? 0.85}" ${opts.dash ? `stroke-dasharray="${opts.dash}"` : ""} marker-end="url(#${mk})" ${opts.both ? `marker-start="url(#${mk})"` : ""}/>`;
}
export function label(x, y, t, opts = {}) {
  const col = TONE[opts.tone] ?? opts.tone ?? C.dim;
  const fs = opts.fs ?? 10;
  const wpx = t.length * fs * 0.56 + 8;
  const ax = opts.anchor === "start" ? x : opts.anchor === "end" ? x - wpx : x - wpx / 2;
  return `<g>${opts.bg === false ? "" : `<rect x="${ax}" y="${y - fs + 1}" width="${wpx}" height="${fs + 5}" rx="3" fill="${C.bg}" opacity="0.92"/>`}
<text x="${ax + 4}" y="${y + 1.5}" font-size="${fs}" fill="${col}" font-family="Geist Mono, monospace">${esc(t)}</text></g>`;
}
export function badge(x, y, n, tone = "brass") {
  const col = TONE[tone] ?? tone;
  return `<g><circle cx="${x}" cy="${y}" r="8.5" fill="${col}"/><text x="${x}" y="${y + 3.6}" font-size="10" font-weight="700" fill="${C.bg}" text-anchor="middle">${n}</text></g>`;
}

/** simple line/area chart. series: [{pts:[[x,y]], tone, w, dash, area}] */
export function chart({ w = 1000, h = 300, xr, yr, series, xt = [], yt = [], xl = "", yl = "", extra = "", pad = [48, 18, 34, 14], logy = false }) {
  const [L, R, B, T] = pad;
  const fy = (v) => (logy ? Math.log10(v) : v);
  const X = (v) => L + ((v - xr[0]) / (xr[1] - xr[0])) * (w - L - R);
  const Y = (v) => h - B - ((fy(v) - fy(yr[0])) / (fy(yr[1]) - fy(yr[0]))) * (h - B - T);
  let s = "";
  for (const t of yt) s += `<line x1="${L}" x2="${w - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="${C.line}"/><text x="${L - 6}" y="${Y(t) + 3.5}" font-size="10" fill="${C.faint}" text-anchor="end" font-family="Geist Mono, monospace">${t}</text>`;
  for (const t of xt) s += `<line x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${h - B}" stroke="${C.line}"/><text x="${X(t)}" y="${h - B + 14}" font-size="10" fill="${C.faint}" text-anchor="middle" font-family="Geist Mono, monospace">${t}</text>`;
  s += `<line x1="${L}" x2="${w - R}" y1="${h - B}" y2="${h - B}" stroke="${C.faint}" stroke-opacity="0.6"/>`;
  for (const se of series) {
    const col = TONE[se.tone] ?? se.tone ?? C.brass;
    const d = se.pts.map(([x, y], i) => `${i ? "L" : "M"}${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join("");
    if (se.area) s += `<path d="${d}L${X(se.pts.at(-1)[0])},${h - B}L${X(se.pts[0][0])},${h - B}z" fill="${col}" opacity="0.12"/>`;
    s += `<path d="${d}" fill="none" stroke="${col}" stroke-width="${se.w ?? 2}" ${se.dash ? `stroke-dasharray="${se.dash}"` : ""}/>`;
    if (se.dots) for (const [x, y] of se.pts) s += `<circle cx="${X(x)}" cy="${Y(y)}" r="${se.r ?? 3}" fill="${col}"/>`;
  }
  if (xl) s += `<text x="${(L + w - R) / 2}" y="${h - 4}" font-size="10.5" fill="${C.dim}" text-anchor="middle">${xl}</text>`;
  if (yl) s += `<text x="12" y="${(T + h - B) / 2}" font-size="10.5" fill="${C.dim}" text-anchor="middle" transform="rotate(-90 12 ${(T + h - B) / 2})">${yl}</text>`;
  return svg(w, h, s + (typeof extra === "function" ? extra(X, Y) : extra), "chart");
}
