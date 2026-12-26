import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().pipe(z.email("اكتب بريدًا إلكترونيًا صحيحًا.")),
  password: z.string().min(1, "اكتب كلمة المرور.").max(200, "كلمة المرور طويلة جدًا."),
});

export type LoginState = {
  error?: string;
  fieldErrors?: { email?: string; password?: string };
  /** Returned so the field keeps its value; the password never is. */
  email?: string;
};

/** An hCaptcha response token: opaque, single-use, a few KB at most. */
export const captchaTokenSchema = z.string().trim().min(1).max(8192);
