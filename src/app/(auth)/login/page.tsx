import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageMain } from "@/components/layout/page-main";
import { PageHeader } from "@/components/shared/page-header";
import { Card } from "@/components/ui/card";
import { destinationAfterLogin } from "@/features/auth/access";
import { GoogleLoginButton } from "@/features/auth/google-login-button";
import { LoginForm } from "@/features/auth/login-form";
import { LogoutButton } from "@/features/auth/logout-button";
import { loginMessages, reasonMessage } from "@/features/auth/messages";
import { getSessionState } from "@/features/auth/session";

export const metadata: Metadata = { title: "تسجيل الدخول" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const [{ next, reason }, state] = await Promise.all([searchParams, getSessionState()]);

  if (state.status === "active") redirect(destinationAfterLogin(state.user.role, next));

  // The current session decides the message; the URL is only a fallback.
  const notice =
    state.status === "unconfigured"
      ? loginMessages.unconfigured
      : state.status === "inactive"
        ? loginMessages.inactive
        : state.status === "no-profile"
          ? loginMessages.noProfile
          : state.status === "unavailable"
            ? loginMessages.unavailable
            : reasonMessage(reason);
  const stuckSession = ["inactive", "no-profile", "unavailable"].includes(state.status);

  return (
    <PageMain>
      <PageHeader
        title="تسجيل الدخول"
        description="سجّل بجوجل في ثانية، أو ادخل بالإيميل وكلمة المرور."
      />
      <Container className="py-10 sm:py-14">
        <Card className="mx-auto flex max-w-md flex-col gap-4 p-6">
          {notice && (
            <p role="status" className="rounded-md border border-input bg-muted p-3 text-sm">
              {notice}
            </p>
          )}
          <GoogleLoginButton
            next={typeof next === "string" ? next : undefined}
            disabled={state.status === "unconfigured"}
          />
          <div className="flex items-center gap-3 text-sm text-muted-foreground" aria-hidden="true">
            <span className="h-px flex-1 bg-border" />
            أو بالإيميل وكلمة المرور
            <span className="h-px flex-1 bg-border" />
          </div>
          <LoginForm
            next={typeof next === "string" ? next : undefined}
            disabled={state.status === "unconfigured"}
          />
          {stuckSession && <LogoutButton />}
        </Card>
      </Container>
    </PageMain>
  );
}
