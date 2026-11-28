import { ClientOnly } from "@/components/shell/ClientOnly";
import { RecordWorkspace } from "@/components/record/RecordWorkspace";

export const metadata = { title: "Machine health record | Karkhana AI" };

export default function RecordPage() {
  return (
    <ClientOnly>
      <RecordWorkspace />
    </ClientOnly>
  );
}
