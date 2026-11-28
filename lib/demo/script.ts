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
  | { t: "caption"; title: string; body: string }
  | { t: "call"; fn: "degraded" };

export type Chapter = { title: string; caption: { title: string; body: string }; narration: string; steps: Step[] };

export const FILM: Chapter[] = [
  {
    title: "A small factory, running blind",
    caption: { title: "Meet Demo Plant 01", body: "Six machines in an Indian auto-component shop. One of them is starting to fail, and nobody can hear it yet." },
    narration: "Meet Demo Plant 01. Six machines in an Indian auto-component shop. One of them is starting to fail, and nobody can hear it yet.",
    steps: [
      { t: "call", fn: "degraded" },
      { t: "go", path: "/" },
      { t: "wait", ms: 2500 },
      { t: "scrollBy", vh: 1.1, ms: 5000 },
      { t: "caption", title: "Three clip-on sensors", body: "An accelerometer, a current clamp and a thermocouple. No PLC, no rewiring." },
      { t: "scrollBy", vh: 1.3, ms: 6000 },
      { t: "caption", title: "The outer race is spalling", body: "Every ball that crosses the spall rings the housing at 795 hertz. The engine hears it far above this machine's own baseline." },
      { t: "scrollBy", vh: 1.1, ms: 5000 },
    ],
  },
  {
    title: "Six machines. One is failing.",
    caption: { title: "The plant, live", body: "Status halos, beacons and a heat map show where attention is needed. The camera flies down the aisle." },
    narration: "Here is the plant, live. Status halos and beacons show where attention is needed.",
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
    title: "Inside the machine",
    caption: { title: "The digital twin replays the failure", body: "X-ray the enclosure. Watch the front bearing go from healthy, to degrading, to fault, with the engine's own readings." },
    narration: "The digital twin replays the failure. The front bearing goes from healthy, to degrading, to fault.",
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
    title: "Hear it. See it grow.",
    caption: { title: "The stethoscope view", body: "The demodulated vibration, played as sound: the buzz is the spall. Below it, thirty days of spectra rise into a ridge." },
    narration: "This is what a technician hears through a stethoscope. The buzz is the spall.",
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
    title: "The diagnosis, explained",
    caption: { title: "Evidence, not a black box", body: "What happened, the evidence, where it is, why this fault and not another, what it costs, and what to do." },
    narration: "The diagnosis explains itself. What happened, the evidence, why this fault, and what to do.",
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
    title: "Repair now, or wait?",
    caption: { title: "The money, in rupees", body: "A planned Sunday repair against a breakdown on a working day. Drag the breakdown hours and the gap widens." },
    narration: "Planned repair, or breakdown? The answer is in rupees.",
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
    title: "The owner says yes",
    caption: { title: "Approval on a phone, in Hindi or English", body: "The owner tears the stub. The approval reaches the desk on every device. Nothing is ever ordered without it." },
    narration: "The owner approves on a phone. Nothing is ever ordered without that.",
    steps: [
      { t: "go", path: "/owner" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "हिं" },
      { t: "wait", ms: 2000 },
      { t: "click", name: /^मंज़ूर करें/, optional: true },
      { t: "wait", ms: 3000 },
    ],
  },
  {
    title: "More than maintenance",
    caption: { title: "OEE from the same clamp", body: "Availability, speed and quality for every machine, worked out from current alone. Replay the whole day." },
    narration: "The same clamp measures productivity. Here is the whole day, replayed.",
    steps: [
      { t: "go", path: "/oee" },
      { t: "wait", ms: 2500 },
      { t: "click", name: "Replay the day" },
      { t: "wait", ms: 6000 },
    ],
  },
  {
    title: "Cut the bill",
    caption: { title: "The demand guard", body: "The bill charges for the highest fifteen minutes of the month. Stagger the restarts after a break and the peak falls." },
    narration: "Stagger the restarts after a break, and the billed peak falls.",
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
    title: "Before and after",
    caption: { title: "One month, with and without Karkhana", body: "Same shop, same machines. Every number comes from the engines you just watched." },
    narration: "Same shop. Same machines. Here is one month, with and without Karkhana.",
    steps: [
      { t: "go", path: "/story" },
      { t: "wait", ms: 15500 },
    ],
  },
];

type DemoState = { running: boolean; paused: boolean; chapter: number; narrate: boolean; start: () => void; stop: () => void; setPaused: (v: boolean) => void; setChapter: (i: number) => void; setNarrate: (v: boolean) => void };

export const useDemo = create<DemoState>((set) => ({
  running: false,
  paused: false,
  chapter: 0,
  narrate: false,
  start: () => set({ running: true, paused: false, chapter: 0 }),
  stop: () => set({ running: false, paused: false }),
  setPaused: (paused) => set({ paused }),
  setChapter: (chapter) => set({ chapter }),
  setNarrate: (narrate) => set({ narrate }),
}));

export const startDemo = () => useDemo.getState().start();
