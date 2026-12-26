"use client";

import HCaptcha from "@hcaptcha/react-hcaptcha";
import { useActionState, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { getHcaptchaSiteKey } from "@/lib/captcha";

import { signIn } from "./actions";
import { loginMessages } from "./messages";
import type { LoginState } from "./schema";

const initialState: LoginState = {};

function fieldProps(name: "email" | "password", error: string | undefined) {
  return {
    id: `login-${name}`,
    name,
    required: true,
    dir: "ltr",
    className: "text-end",
    "aria-invalid": Boolean(error),
    "aria-describedby": error ? `login-${name}-error` : undefined,
  } as const;
}

function FieldError({ name, message }: { name: string; message?: string }) {
  return (
    message && (
      <p id={`login-${name}-error`} className="text-sm font-bold text-destructive">
        {message}
      </p>
    )
  );
}

export function LoginForm({ next, disabled }: { next?: string; disabled?: boolean }) {
  const siteKey = getHcaptchaSiteKey();
  const captcha = useRef<HCaptcha>(null);
  const [token, setToken] = useState<string | null>(null);
  const [captchaIssue, setCaptchaIssue] = useState<string | null>(null);

  const [state, action, pending] = useActionState(
    async (previous: LoginState, formData: FormData) => {
      const result = await signIn(previous, formData);
      // A CAPTCHA token works once, so every attempt needs a new one. Success
      // redirects before reaching this point.
      captcha.current?.resetCaptcha();
      setToken(null);
      return result;
    },
    initialState,
  );

  const needsCaptcha = !token && !captchaIssue && Boolean(siteKey);

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {next && <input type="hidden" name="next" value={next} />}
      <input type="hidden" name="captchaToken" value={token ?? ""} />
      <div className="flex flex-col gap-1">
        <Label htmlFor="login-email">البريد الإلكتروني</Label>
        <Input
          {...fieldProps("email", state.fieldErrors?.email)}
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          disabled={disabled}
        />
        <FieldError name="email" message={state.fieldErrors?.email} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="login-password">كلمة المرور</Label>
        <Input
          {...fieldProps("password", state.fieldErrors?.password)}
          type="password"
          autoComplete="current-password"
          disabled={disabled}
        />
        <FieldError name="password" message={state.fieldErrors?.password} />
      </div>
      {siteKey ? (
        <div dir="ltr" className="flex justify-center overflow-x-auto">
          <HCaptcha
            ref={captcha}
            sitekey={siteKey}
            languageOverride="ar"
            sentry={false}
            onVerify={(value) => {
              setToken(value);
              setCaptchaIssue(null);
            }}
            onExpire={() => {
              setToken(null);
              setCaptchaIssue(loginMessages.captchaExpired);
            }}
            onChalExpired={() => {
              setToken(null);
              setCaptchaIssue(loginMessages.captchaExpired);
            }}
            onError={() => {
              setToken(null);
              setCaptchaIssue(loginMessages.captchaWidgetError);
            }}
          />
        </div>
      ) : (
        <p role="alert" className="font-bold text-destructive">
          {loginMessages.captchaUnconfigured}
        </p>
      )}
      {needsCaptcha && (
        <p className="text-sm text-muted-foreground">أكمل التحقق الأمني لتفعيل زر الدخول.</p>
      )}
      <p role="alert" className="font-bold text-destructive empty:hidden">
        {captchaIssue ?? state.error}
      </p>
      <Button type="submit" size="lg" disabled={disabled || pending || !token}>
        {pending ? "جارٍ الدخول…" : "تسجيل الدخول"}
      </Button>
    </form>
  );
}
