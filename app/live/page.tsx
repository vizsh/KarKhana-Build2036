import { ClientOnly } from "@/components/shell/ClientOnly";
import { LiveConsole } from "@/components/live/LiveConsole";

export const metadata = { title: "Live console | Karkhana AI" };

export default function LivePage() {
  return (
    <ClientOnly>
      <LiveConsole />
    </ClientOnly>
  );
}
