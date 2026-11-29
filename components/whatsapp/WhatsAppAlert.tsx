"use client";

import { useState } from "react";
import { WhatsappLogo, PaperPlaneTilt, ArrowSquareOut, CheckCircle, Warning } from "@phosphor-icons/react";
import type { WorkOrder } from "@/lib/store";
import { useDecision } from "@/lib/useAnalysis";
import { useSession } from "@/lib/session";

type Result = { mode: "sent" | "preview" | "error"; text: string; link?: string; to?: string; error?: string };

/**
 * Sends the repair decision to the owner on WhatsApp with Approve / Defer / Reject buttons.
 * The owner's tap comes back through /api/whatsapp/webhook and updates the work order everywhere.
 * Without WhatsApp credentials on the server, it shows the exact message and a wa.me link.
 */
export function WhatsAppAlert({ workOrder }: { workOrder: WorkOrder }) {
  const role = useSession((s) => s.session?.role);
  const result = useDecision();
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const can = role === "supervisor" || role === "owner";

  const send = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/whatsapp/notify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ workOrder: { ...workOrder, createdAt: workOrder.createdAt || Date.now() }, breakdown: result.breakdown.total }) });
      const j = await r.json();
      setRes(r.ok || j.text ? j : { mode: "error", text: "", error: j.error ?? `Error ${r.status}` });
    } catch {
      setRes({ mode: "error", text: "", error: "Could not reach the server" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[10px] border border-[#25d366]/30 bg-[#0b1410] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.1em] text-[#5fd892]">
          <WhatsappLogo size={15} weight="fill" /> Owner alert on WhatsApp
        </span>
        <button
          type="button"
          onClick={send}
          disabled={!can || busy}
          title={can ? "Send the approval request to the owner" : "Sign in as the supervisor or the owner"}
          className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#25d366] px-3 text-[12.5px] font-semibold text-[#06281a] disabled:opacity-45"
        >
          <PaperPlaneTilt size={13} weight="fill" /> {busy ? "Sending…" : res?.mode === "sent" ? "Send again" : "Send to owner"}
        </button>
      </div>
      {res && (
        <div className="mt-3">
          <div className="max-w-[340px] rounded-[10px] rounded-tl-[2px] bg-[#1f2c26] px-3 py-2 text-[12.5px] leading-snug text-[#e9efe9] whitespace-pre-line">{res.text || "—"}</div>
          {res.text && (
            <div className="mt-1 grid max-w-[340px] grid-cols-3 gap-1">
              {["Approve", "Defer 1 week", "Reject"].map((b) => (
                <span key={b} className="rounded-[8px] bg-[#1f2c26] py-1.5 text-center text-[12px] font-medium text-[#53bdeb]">
                  {b}
                </span>
              ))}
            </div>
          )}
          <p className="mt-2 flex items-start gap-1.5 text-[12px] leading-snug text-fg-dim">
            {res.mode === "sent" && (
              <>
                <CheckCircle size={14} className="mt-px shrink-0 text-[#5fd892]" /> Sent to {res.to}. The owner&apos;s tap updates this work order on every screen.
              </>
            )}
            {res.mode === "preview" && (
              <>
                <Warning size={14} className="mt-px shrink-0 text-inspect" />
                <span>
                  WhatsApp is not connected on this server, so this is the exact message the owner would get.{" "}
                  {res.link && (
                    <a href={res.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[#5fd892] underline-offset-2 hover:underline">
                      Open in WhatsApp <ArrowSquareOut size={12} />
                    </a>
                  )}
                </span>
              </>
            )}
            {res.mode === "error" && (
              <>
                <Warning size={14} className="mt-px shrink-0 text-[#ff8a6b]" /> {res.error}
              </>
            )}
          </p>
        </div>
      )}
    </div>
  );
}
