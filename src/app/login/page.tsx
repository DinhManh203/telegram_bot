import { redirect } from "next/navigation";
import { getAuthConfigStatus, isAuthenticated } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const status = getAuthConfigStatus();
  if (status.configured && (await isAuthenticated())) {
    redirect("/");
  }

  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <LoginForm
        configured={status.configured}
        phoneConfigured={status.phoneConfigured}
        passwordConfigured={status.passwordConfigured}
      />
    </main>
  );
}
