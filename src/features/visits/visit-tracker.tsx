"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { getSupabaseEnv, isSupabaseConfigured } from "@/lib/supabase/env";

import {
  parseSessionPaths,
  SESSION_PATHS_KEY,
  shouldCountVisit,
  validVisitorId,
  VISITOR_ID_KEY,
} from "./visits";

/**
 * Counts one anonymous page view per page per browser session. Fire and
 * forget: a failure (offline, migration not applied yet) must never disturb
 * browsing, so every error is swallowed.
 */
export function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    try {
      const sessionPaths = parseSessionPaths(sessionStorage.getItem(SESSION_PATHS_KEY));
      const path = shouldCountVisit({
        pathname,
        sessionPaths,
        doNotTrack: navigator.doNotTrack,
      });
      if (!path) return;

      let visitorId = validVisitorId(localStorage.getItem(VISITOR_ID_KEY));
      if (!visitorId) {
        visitorId = crypto.randomUUID();
        localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }
      // Mark before sending so a slow network cannot double-count on re-render.
      sessionStorage.setItem(SESSION_PATHS_KEY, JSON.stringify([...sessionPaths, path]));

      // Plain fetch, not the Supabase client: counting a visit must not
      // pull the whole client library into every public page.
      const { url, publishableKey } = getSupabaseEnv();
      void fetch(`${url}/rest/v1/page_views`, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${publishableKey}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify({ visitor_id: visitorId, path }),
        keepalive: true,
      }).catch(() => undefined);
    } catch {
      // Storage can be unavailable (private mode); counting is optional.
    }
  }, [pathname]);

  return null;
}
