import { ClientOnly } from "@/components/shell/ClientOnly";
import { SignIn } from "@/components/session/SignIn";

export const metadata = { title: "Sign in | Karkhana AI" };

export default function SignInPage() {
  return (
    <ClientOnly>
      <SignIn />
    </ClientOnly>
  );
}
