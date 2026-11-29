import { ClientOnly } from "@/components/shell/ClientOnly";
import { FleetWorkspace } from "@/components/fleet/FleetWorkspace";

export const metadata = { title: "Machines and devices | Karkhana AI" };

export default function Page() {
  return (
    <ClientOnly>
      <FleetWorkspace />
    </ClientOnly>
  );
}
