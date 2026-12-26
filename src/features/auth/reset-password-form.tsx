"use client";

import { createClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { PasswordInput } from "./password-input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm() {
  const supabase = useMemo(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    // Without configuration the page still renders; the form stays unready.
    if (!url || !key) return null;
    return createClient(url, key, { auth: { detectSessionInUrl: true, persistSession: false } });
  }, []);
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let cancelled = false;
    supabase.auth.getSession().then(({ data }) => {
      if (!cancelled) setReady(Boolean(data.session));
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!cancelled) setReady(Boolean(session));
    });
    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setMessage(null);
    if (password.length < 8) {
      setMessage("كلمة المرور لازم تكون ٨ حروف أو أرقام على الأقل.");
      return;
    }
    if (password !== confirm) {
      setMessage("كلمتين المرور مش زي بعض.");
      return;
    }
    setPending(true);
    if (!supabase) return;
    const { error } = await supabase.auth.updateUser({ password });
    setPending(false);
    if (error) {
      setMessage("ما قدرناش نغيّر كلمة المرور. اللينك ممكن يكون انتهى، اطلب لينك جديد.");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="font-bold">
          اتغيّرت كلمة المرور ✅ ادخل دلوقتي بالإيميل وكلمة المرور الجديدة.
        </p>
        <Button asChild size="lg">
          <a href="/login">روح لصفحة الدخول</a>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {!ready && (
        <p role="status" className="text-sm text-muted-foreground">
          بنتأكد من لينك التغيير… لو الرسالة دي فضلت، اللينك انتهى واطلب واحد جديد.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor="reset-password">كلمة المرور الجديدة</Label>
        <PasswordInput
          id="reset-password"
          dir="ltr"
          className="text-end"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="reset-confirm">اكتبها تاني</Label>
        <PasswordInput
          id="reset-confirm"
          dir="ltr"
          className="text-end"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          required
        />
      </div>
      {message && (
        <p role="alert" className="font-bold text-destructive">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={!ready || pending}>
        {pending ? "جارٍ الحفظ…" : "احفظ كلمة المرور الجديدة"}
      </Button>
    </form>
  );
}
