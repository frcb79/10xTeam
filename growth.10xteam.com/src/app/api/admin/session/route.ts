import { NextResponse } from "next/server";
import { TEAM_ACCESS_COOKIE, issueTeamSession, validTeamPasscode } from "@/lib/security/team-session";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!validTeamPasscode(body?.passcode)) {
      return NextResponse.json({ error: "Invalid passcode." }, { status: 401 });
    }
    const token = issueTeamSession();
    if (!token) return NextResponse.json({ error: "Internal access unavailable." }, { status: 503 });
    const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set(TEAM_ACCESS_COOKIE, token, { ...cookieOptions, maxAge: 60 * 60 * 8 });
    return response;
  } catch {
    return NextResponse.json({ error: "Could not create team session." }, { status: 400 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(TEAM_ACCESS_COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return response;
}
