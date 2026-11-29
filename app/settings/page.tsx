import { ClientOnly } from "@/components/shell/ClientOnly";
import { SettingsWorkspace } from "@/components/settings/SettingsWorkspace";

export const metadata = { title: "Settings | Karkhana AI" };

export default function Page() {
  return (
    <ClientOnly>
      <SettingsWorkspace />
    </ClientOnly>
  );
}
