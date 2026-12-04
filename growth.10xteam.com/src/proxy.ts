import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { TEAM_ACCESS_COOKIE, verifyTeamSession } from "@/lib/security/team-session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname.startsWith("/team") && pathname !== "/team/access") {
    const hasTeamAccess = verifyTeamSession(request.cookies.get(TEAM_ACCESS_COOKIE)?.value);
    if (!hasTeamAccess) {
      const loginUrl = new URL("/team/access", request.url);
      loginUrl.searchParams.set("next", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (pathname !== "/") {
    return NextResponse.next();
  }

  const destination = request.nextUrl.clone();
  destination.pathname = "/growth-site";
  return NextResponse.rewrite(destination);
}

export const config = {
  matcher: ["/", "/team/:path*"],
};