import { ClientOnly } from "@/components/shell/ClientOnly";
import { ValidationWorkspace } from "@/components/validation/ValidationWorkspace";

export const metadata = { title: "Validation | Karkhana AI" };

export default function ValidationPage() {
  return (
    <ClientOnly>
      <ValidationWorkspace />
    </ClientOnly>
  );
}
