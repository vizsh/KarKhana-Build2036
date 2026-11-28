import { ClientOnly } from "@/components/shell/ClientOnly";
import { OwnerView } from "@/components/owner/OwnerView";

export const metadata = { title: "Owner approvals | Karkhana AI" };

export default function OwnerPage() {
  return (
    <ClientOnly>
      <OwnerView />
    </ClientOnly>
  );
}
