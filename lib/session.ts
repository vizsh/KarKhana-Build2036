"use client";

import { create } from "zustand";

/** Browser side of the role session. The cookie is HttpOnly, so the server is asked who we are. */
export type Role = "owner" | "supervisor" | "mistri";
export type Session = { role: Role; name: string; exp: number };

type S = {
  session: Session | null;
  demo: boolean;
  loaded: boolean;
  refresh: () => Promise<void>;
  signIn: (role: Role, pin: string, name?: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

export const ROLE_LABEL: Record<Role, { en: string; hi: string; can: string }> = {
  owner: { en: "Owner", hi: "मालिक", can: "Approves spending and stops" },
  supervisor: { en: "Supervisor", hi: "सुपरवाइज़र", can: "Runs the floor, raises alerts" },
  mistri: { en: "Mistri", hi: "मिस्त्री", can: "Work orders and repairs" },
};

export const useSession = create<S>((set) => ({
  session: null,
  demo: true,
  loaded: false,
  refresh: async () => {
    try {
      const r = await fetch("/api/session", { cache: "no-store" });
      const j = await r.json();
      set({ session: j.session ?? null, demo: !!j.demo, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },
  signIn: async (role, pin, name) => {
    const r = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role, pin, name }) });
    const j = await r.json();
    if (!r.ok) return j.error ?? "Sign-in failed";
    try { localStorage.removeItem("kk-signed-out"); } catch {}
    set({ session: j.session, demo: !!j.demo, loaded: true });
    return null;
  },
  signOut: async () => {
    await fetch("/api/session", { method: "DELETE" });
    // remember a deliberate sign-out so the demo does not sign the visitor straight back in
    try { localStorage.setItem("kk-signed-out", "1"); } catch {}
    set({ session: null });
  },
}));

/** In the hosted demo the owner PIN is public, so the self-running film can act as the owner. */
export async function ensureDemoOwner() {
  const s = useSession.getState();
  if (!s.loaded) await s.refresh();
  const now = useSession.getState();
  if (now.session?.role === "owner" || !now.demo) return now.session?.role === "owner";
  return (await now.signIn("owner", "2036", "Owner (demo)")) === null;
}
