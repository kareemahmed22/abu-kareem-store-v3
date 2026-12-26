"use client";

import { useEffect } from "react";

/**
 * Registers /sw.js in production only. In development a service worker
 * would fight HMR and serve stale chunks, so it is never registered there.
 * Registration failure (old browser, private mode) is silent: the site
 * works exactly as before, just without install/offline support.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // Offline/install support is an enhancement, never a requirement.
      });
    };

    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}
