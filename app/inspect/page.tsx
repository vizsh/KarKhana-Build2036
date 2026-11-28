import { ClientOnly } from "@/components/shell/ClientOnly";
import { InspectWorkspace } from "@/components/inspect/InspectWorkspace";

export const metadata = { title: "Inspect CNC-04 | Karkhana AI" };

export default function InspectPage() {
  return (
    <ClientOnly>
      <InspectWorkspace />
    </ClientOnly>
  );
}
