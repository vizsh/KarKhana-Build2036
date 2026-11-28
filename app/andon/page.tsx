import { ClientOnly } from "@/components/shell/ClientOnly";
import { AndonBoard } from "@/components/andon/AndonBoard";

export const metadata = { title: "Andon | Karkhana AI" };

export default function AndonPage() {
  return (
    <ClientOnly>
      <AndonBoard />
    </ClientOnly>
  );
}
