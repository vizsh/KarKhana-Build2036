import { ClientOnly } from "@/components/shell/ClientOnly";
import { OeeWorkspace } from "@/components/oee/OeeWorkspace";

export const metadata = { title: "OEE | Karkhana AI" };

export default function OeePage() {
  return (
    <ClientOnly>
      <OeeWorkspace />
    </ClientOnly>
  );
}
