import { ClientOnly } from "@/components/shell/ClientOnly";
import { DiagnosisWorkspace } from "@/components/diagnosis/DiagnosisWorkspace";

export const metadata = { title: "Diagnosis | Karkhana AI" };

export default function DiagnosisPage() {
  return (
    <ClientOnly>
      <DiagnosisWorkspace />
    </ClientOnly>
  );
}
