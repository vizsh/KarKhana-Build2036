import { ClientOnly } from "@/components/shell/ClientOnly";
import { CarbonWorkspace } from "@/components/carbon/CarbonWorkspace";

export const metadata = { title: "Carbon ledger | Karkhana AI" };

export default function CarbonPage() {
  return (
    <ClientOnly>
      <CarbonWorkspace />
    </ClientOnly>
  );
}
