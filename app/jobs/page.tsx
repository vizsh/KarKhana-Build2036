import { ClientOnly } from "@/components/shell/ClientOnly";
import { JobsWorkspace } from "@/components/jobs/JobsWorkspace";

export const metadata = { title: "Jobs | Karkhana AI" };

export default function Page() {
  return (
    <ClientOnly>
      <JobsWorkspace />
    </ClientOnly>
  );
}
