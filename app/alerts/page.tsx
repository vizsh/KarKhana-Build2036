import { ClientOnly } from "@/components/shell/ClientOnly";
import { AlertsWorkspace } from "@/components/alerts/AlertsWorkspace";

export const metadata = { title: "Alerts | Karkhana AI" };

export default function Page() {
  return (
    <ClientOnly>
      <AlertsWorkspace />
    </ClientOnly>
  );
}
