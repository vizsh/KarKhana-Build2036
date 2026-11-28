import { ClientOnly } from "@/components/shell/ClientOnly";
import { FlowWorkspace } from "@/components/flow/FlowWorkspace";

export const metadata = { title: "Line flow | Karkhana AI" };

export default function FlowPage() {
  return (
    <ClientOnly>
      <FlowWorkspace />
    </ClientOnly>
  );
}
