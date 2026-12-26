"use client";

import "@fontsource-variable/cairo";
import "./globals.css";

import { type ErrorBoundaryProps, ErrorState } from "@/components/shared/error-state";
import { localeConfig } from "@/config/locale";

/** Replaces the root layout when it fails, so it renders its own document. */
export default function GlobalError(props: ErrorBoundaryProps) {
  return (
    <html lang={localeConfig.lang} dir={localeConfig.dir}>
      <body>
        <title>حدث خطأ</title>
        <ErrorState {...props} />
      </body>
    </html>
  );
}
