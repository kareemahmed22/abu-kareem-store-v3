export const loginMessages = {
  invalidCredentials: "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
  emailNotConfirmed: "البريد الإلكتروني لم يتم تأكيده بعد. تواصل مع مدير المحل.",
  tooManyAttempts: "محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.",
  network: "تعذر الاتصال بخدمة تسجيل الدخول. تأكد من الإنترنت وحاول مرة أخرى.",
  inactive: "هذا الحساب موقوف. تواصل مع مدير المحل.",
  noProfile: "هذا الحساب غير مكتمل الإعداد. تواصل مع مدير المحل.",
  unavailable: "تعذر التحقق من الحساب الآن. حاول مرة أخرى بعد قليل.",
  unconfigured: "تسجيل الدخول غير متاح حاليًا.",
  /** Supabase refused the CAPTCHA token (expired, used twice, or invalid). */
  captcha: "فشل التحقق الأمني. أعد التحقق ثم حاول مرة أخرى.",
  captchaRequired: "أكمل التحقق الأمني قبل تسجيل الدخول.",
  captchaExpired: "انتهت صلاحية التحقق الأمني. أعد التحقق ثم حاول مرة أخرى.",
  captchaWidgetError: "تعذر إكمال التحقق الأمني. أعد المحاولة، أو أعد تحميل الصفحة.",
  captchaUnconfigured: "التحقق الأمني غير مُهيّأ في الموقع. تواصل مع مدير الموقع.",
  unknown: "تعذر تسجيل الدخول. حاول مرة أخرى.",
  googleFailed: "تعذر بدء الدخول بجوجل. حاول مرة أخرى، أو ادخل بالإيميل وكلمة المرور.",
} as const;

/** Messages for the `reason` query parameter of `/login`. */
const reasonMessages: Record<string, string> = {
  expired: "انتهت الجلسة. سجّل الدخول مرة أخرى.",
  inactive: loginMessages.inactive,
  "no-profile": loginMessages.noProfile,
  unavailable: loginMessages.unavailable,
  "signed-out": "تم تسجيل الخروج.",
  "oauth-error": "تعذر إكمال الدخول بجوجل. حاول مرة أخرى.",
};

export function reasonMessage(reason: unknown) {
  return typeof reason === "string" && Object.hasOwn(reasonMessages, reason)
    ? reasonMessages[reason]
    : undefined;
}

/**
 * Maps Supabase Auth errors to Arabic. Server text is never shown, and unknown
 * email and wrong password give the same message.
 */
export function loginErrorMessage(error: { code?: string; status?: number; name?: string }) {
  if (error.status === 429 || error.code === "over_request_rate_limit") {
    return loginMessages.tooManyAttempts;
  }
  switch (error.code) {
    case "invalid_credentials":
      return loginMessages.invalidCredentials;
    case "email_not_confirmed":
      return loginMessages.emailNotConfirmed;
    case "user_banned":
      return loginMessages.inactive;
    // Supabase Attack Protection (CAPTCHA) is on but the app sends no token.
    case "captcha_failed":
      return loginMessages.captcha;
  }
  if (error.name === "AuthRetryableFetchError") return loginMessages.network;
  return loginMessages.unknown;
}
