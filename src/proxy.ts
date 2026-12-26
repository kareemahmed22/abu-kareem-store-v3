import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

export function proxy(request: NextRequest) {
  return updateSession(request);
}

// Only routes that read the session. Public pages never pass through here.
// A new page that reads the session must be added (see `protectedPaths`).
export const config = {
  matcher: ["/login", "/account/:path*", "/admin/:path*", "/technician/:path*"],
};
