import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ClientOnly } from "@/components/shell/ClientOnly";
import { TwinViewer } from "@/components/twins/TwinViewer";
import { TWINS, twinById } from "@/lib/twins/registry";

export function generateStaticParams() {
  return TWINS.map((t) => ({ machine: t.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ machine: string }> }) {
  const { machine } = await params;
  const t = twinById(machine);
  return { title: t ? `${t.name} twin | Karkhana AI` : "Twin | Karkhana AI" };
}

async function TwinRoute({ params }: { params: Promise<{ machine: string }> }) {
  const { machine } = await params;
  if (!twinById(machine)) notFound();
  return (
    <ClientOnly label="Loading the twin">
      <TwinViewer machineId={machine} />
    </ClientOnly>
  );
}

export default function TwinPage({ params }: { params: Promise<{ machine: string }> }) {
  return (
    <Suspense fallback={<div className="workspace grid place-items-center font-mono text-[12px] uppercase tracking-[0.12em] text-fg-faint">Loading the twin</div>}>
      <TwinRoute params={params} />
    </Suspense>
  );
}
