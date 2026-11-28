import { ClientOnly } from "@/components/shell/ClientOnly";
import { StoryWorkspace } from "@/components/story/StoryWorkspace";

export const metadata = { title: "Before and after | Karkhana AI" };

export default function StoryPage() {
  return (
    <ClientOnly>
      <StoryWorkspace />
    </ClientOnly>
  );
}
