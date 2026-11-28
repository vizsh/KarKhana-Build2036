"use client";


import { OwnerGate } from "@/components/shell/RoleGate";
import { useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft } from "@phosphor-icons/react";
import { useKarkhana } from "@/lib/store";
import { usePlan } from "@/lib/approval";
import { inr } from "@/lib/engine/decision";
import { componentLabel } from "@/lib/components";
import { Plate } from "@/components/world/Plate";
import { ProvenanceMark, KeyButton } from "@/components/world/Marks";
import { TearTag } from "@/components/maintenance/TearTag";
import { SyncBadge } from "@/components/shell/SyncBadge";
import { wearTrend } from "@/lib/engine/trend";
import { alarmLevel, timeToAlarm } from "@/lib/engine/prognosis";

type Lang = "en" | "hi";

const T = {
  owner: { en: "Owner", hi: "मालिक" },
  waiting: { en: "Waiting for you", hi: "आपकी मंज़ूरी बाकी" },
  nothing: { en: "Nothing is waiting for your approval.", hi: "आपकी मंज़ूरी के लिए कुछ बाकी नहीं है।" },
  scheduled: { en: "Repair scheduled", hi: "मरम्मत तय हो गई" },
  planned: { en: "Planned repair", hi: "योजनाबद्ध मरम्मत" },
  breakdown: { en: "If it breaks", hi: "टूटने पर" },
  saves: { en: "Planning saves", hi: "योजना से बचत" },
  evidence: { en: "Why the tag is on", hi: "टैग क्यों लगा" },
  approve: { en: "Approve", hi: "मंज़ूर करें" },
  defer: { en: "Defer a week", hi: "एक हफ़्ता टालें" },
  reject: { en: "Reject", hi: "मना करें" },
  recent: { en: "Recent", hi: "हाल की गतिविधि" },
  urgency: { en: "Experimental estimate", hi: "प्रायोगिक अनुमान" },
  desk: { en: "Back to the desk", hi: "डेस्क पर लौटें" },
} as const;

const num = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Number(v.toPrecision(3)).toString());
const fmtTime = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/**
 * The owner's phone: one column, the tags that need a decision, and the stub to tear.
 * Same browser state as the desk; another tab updates within a moment of a change here.
 */
export function OwnerView() {
  const [lang, setLang] = useState<Lang>("en");
  const t = (k: keyof typeof T) => T[k][lang];
  const { analysis, result, top, active, last, actionable, canApprove, draft, approve, reject, defer, torn, slot } = usePlan(true);
  const params = useKarkhana((s) => s.sim);
  const prog = useMemo(() => timeToAlarm(wearTrend(params), alarmLevel(params)), [params]);
  const timeline = useKarkhana((s) => s.timeline);
  const recent = [...timeline].sort((a, b) => b.at - a.at).slice(0, 5);
  const pending = actionable && !torn;
  const deferredOrRejected = last && (last.status === "deferred" || last.status === "rejected") && !active;
  const support = top.evidence.filter((e) => e.supports).slice(0, 3);

  return (
    <main className={clsx("mx-auto flex w-full max-w-[440px] flex-col gap-6 px-4 pb-10 pt-4", lang === "hi" && "font-deva")} lang={lang === "hi" ? "hi" : "en"}>
      <Plate className="flex items-center justify-between px-5 py-3" inset={6}>
        <div>
          <div className="engraved font-display text-[20px] font-bold uppercase tracking-[0.14em]">Karkhana</div>
          <div className="engraved text-[12px] text-ink-soft">{t("owner")} · Demo Plant 01</div>
        </div>
        <div role="group" aria-label="Language" className="flex rounded-[2px] bg-ink/10 p-0.5">
          {(["en", "hi"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
              className={clsx("h-8 min-w-10 rounded-[1px] px-2 text-[13px] font-semibold", lang === l ? "bg-graphite text-paper" : "engraved text-ink-soft")}
            >
              {l === "en" ? "EN" : "हिं"}
            </button>
          ))}
        </div>
      </Plate>

      <section aria-labelledby="owner-waiting" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h1 id="owner-waiting" className="font-display text-[26px] font-semibold leading-none text-fg">
            {pending ? t("waiting") : torn ? t("scheduled") : t("nothing")}
          </h1>
          <ProvenanceMark kind="simulated" />
        </div>

        {(pending || torn) && (
          <>
            <div className="flex justify-center pt-8">
              <TearTag
                state={torn ? "scheduled" : analysis.tag}
                machine="CNC-04"
                lines={[top.fault.replace("Possible ", ""), componentLabel(top.componentId), draft.window]}
                torn={torn}
                canTear={pending && canApprove}
                onTear={() => approve("phone")}
                woId={draft.id}
              />
            </div>

            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[2px] bg-[var(--rule)]">
              <div className="bg-graphite-2 px-3 py-3">
                <dt className="font-mono text-[10px] uppercase text-fg-faint">{t("planned")}</dt>
                <dd className="mt-1 font-display text-[22px] font-bold tabular-nums text-fg">{inr(result.planned.total)}</dd>
              </div>
              <div className="bg-graphite-2 px-3 py-3">
                <dt className="font-mono text-[10px] uppercase text-fg-faint">{t("breakdown")}</dt>
                <dd className="mt-1 font-display text-[22px] font-bold tabular-nums text-fg-dim">{inr(result.breakdown.total)}</dd>
              </div>
              <div className="col-span-2 bg-graphite-2 px-3 py-2.5 text-[13.5px] text-fg-dim">
                {t("saves")} <span className="font-semibold text-ok">{inr(result.difference)}</span> · {result.downtimeSavedH.toFixed(0)} h
              </div>
            </dl>

            {pending && support.length > 0 && (
              <div>
                <h2 className="mb-2 font-mono text-[10.5px] uppercase text-fg-faint">{t("evidence")}</h2>
                <ul className="flex flex-col gap-1.5 text-[13.5px] leading-snug text-fg-dim">
                  {support.map((e) => (
                    <li key={e.id} className="flex gap-2">
                      <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 bg-[var(--inspect)]" />
                      <span lang="en">
                        {e.label}: <span className="tabular-nums text-fg">{num(e.value)} {e.unit}</span> against {num(e.baseline)} {e.unit} usual
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {pending && prog.kind === "trend" && !prog.alreadyAbove && (
              <p className="border-l-2 border-[var(--inspect)] pl-3 text-[13px] leading-snug text-fg-dim" lang="en">
                <span className="font-mono text-[10px] uppercase text-inspect">{t("urgency")}</span>
                <br />
                End-of-wear level in about {Math.round(prog.lo)} to {Math.round(prog.hi)} days. The planned window ({slot.short}) is {slot.daysAway} days away
                {slot.daysAway > prog.lo ? ", so consider an earlier stop." : "."}
              </p>
            )}

            {pending && <OwnerGate lang={lang} />}
            {pending && (
              <div className="grid grid-cols-3 gap-2">
                <KeyButton onClick={() => approve("phone")} disabled={!canApprove} className="col-span-3 h-12 text-[16px]">
                  {t("approve")} · {inr(result.planned.total)}
                </KeyButton>
                <KeyButton tone="graphite" onClick={defer} disabled={!canApprove} className="col-span-2">
                  {t("defer")}
                </KeyButton>
                <KeyButton tone="graphite" onClick={reject} disabled={!canApprove}>
                  {t("reject")}
                </KeyButton>
              </div>
            )}
          </>
        )}

        {deferredOrRejected && !pending && (
          <p className="text-[13px] text-fg-dim">
            {last.id}: {last.status}.
          </p>
        )}
        <p className="text-[11.5px] leading-snug text-fg-faint">
          Approvals here reach the desk on any device through the plant server. Nothing is sent to a technician or supplier.
        </p>
        <SyncBadge tone="dark" />
      </section>

      <section aria-labelledby="owner-recent">
        <h2 id="owner-recent" className="mb-2 font-mono text-[10.5px] uppercase text-fg-faint">
          {t("recent")}
        </h2>
        <ol className="flex flex-col divide-y divide-[var(--rule)] border-y border-[var(--rule)]">
          {recent.map((e) => (
            <li key={e.id} className="py-2.5 text-[13px] leading-snug text-fg-dim" lang="en">
              <div className="font-mono text-[10px] uppercase text-fg-faint">
                {fmtTime(e.at)} · {e.kind}
              </div>
              {e.text}
            </li>
          ))}
        </ol>
      </section>

      <Link href="/maintenance" className="inline-flex items-center gap-2 self-start text-[13.5px] text-fg-dim underline-offset-4 hover:text-fg hover:underline">
        <ArrowLeft size={14} /> {t("desk")}
      </Link>
    </main>
  );
}
