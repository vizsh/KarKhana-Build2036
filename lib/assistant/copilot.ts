"use client";

import { create } from "zustand";
import type { Action, Block } from "./brain";

/* Shared state between the assistant panel and the on-screen copilot that runs its actions. */

export type CopilotOutput = { blocks: Block[]; done: string[] };

type S = {
  running: boolean;
  steps: string[];
  step: number;
  runner: ((a: Action[]) => Promise<CopilotOutput>) | null;
  setRunner: (r: S["runner"]) => void;
};

export const useCopilot = create<S>((set) => ({
  running: false,
  steps: [],
  step: 0,
  runner: null,
  setRunner: (runner) => set({ runner }),
}));

export async function runActions(actions: Action[]): Promise<CopilotOutput> {
  const r = useCopilot.getState().runner;
  if (!r) return { blocks: [{ type: "md", md: "The on-screen copilot is not available on this page." }], done: [] };
  return r(actions);
}

/** Finds a control by its accessible name (aria-label or visible text), like a person reading the screen. */
export function findControl(name: string | RegExp): HTMLElement | null {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const els = Array.from(document.querySelectorAll<HTMLElement>("button, a, [role=tab], [role=menuitem], label"));
  const match = (el: HTMLElement) => {
    if (el.closest("[data-assistant]")) return false; // never click inside the assistant itself
    const label = norm(el.getAttribute("aria-label") ?? el.textContent ?? "");
    return typeof name === "string" ? label === name || label.startsWith(name) : name.test(label);
  };
  return els.find((el) => match(el) && el.offsetParent !== null) ?? null;
}

export function findRange(label: string): HTMLInputElement | null {
  const norm = (s: string) => s.replace(/\s+/g, " ").trim();
  const byAria = document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
  if (byAria) return byAria;
  const lab = Array.from(document.querySelectorAll("label")).find((l) => norm(l.textContent ?? "").startsWith(label));
  const id = lab?.getAttribute("for");
  if (id) return document.getElementById(id) as HTMLInputElement | null;
  return lab?.parentElement?.querySelector<HTMLInputElement>("input[type=range]") ?? lab?.closest("div")?.querySelector<HTMLInputElement>("input[type=range]") ?? null;
}
