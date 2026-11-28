import { ClientOnly } from "@/components/shell/ClientOnly";
import { SignalsWorkspace } from "@/components/signals/SignalsWorkspace";

export const metadata = { title: "Signal workbench | Karkhana AI" };

export default function SignalsPage() {
  return (
    <ClientOnly>
      <SignalsWorkspace />
    </ClientOnly>
  );
}
