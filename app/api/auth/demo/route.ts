import { NextRequest, NextResponse } from "next/server";
import { validateCsrfOrigin, createCsrfErrorResponse } from "@/lib/csrf";
import { visitorHeaders } from "@/lib/visitorAddress";

const BACKEND_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const COOKIE_NAME = "arqau_refresh";
const ROLES = ["employee", "manager", "owner"];

// A sleeping backend needs about a minute to answer its first request.
export const maxDuration = 60;

/** Opens the public demo, changes the role in it, or starts it over. The session it gives is an ordinary one. */
export async function POST(request: NextRequest) {
  const csrf = validateCsrfOrigin(request);
  if (!csrf.valid) return createCsrfErrorResponse(csrf.error || "Invalid origin");

  const body = await request.json().catch(() => null);
  if (!ROLES.includes(body?.role)) return NextResponse.json({ error: "Invalid request body" }, { status: 400 });

  // Present only inside the demo: tells the backend which copy is meant.
  const authorization = request.headers.get("Authorization");
  let response: Response;
  try {
    response = await fetch(`${BACKEND_URL}/demo/${body.reset === true ? "reset" : "session"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}), ...visitorHeaders(request) },
      body: JSON.stringify({ role: body.role, language: body.language === "ru" ? "ru" : "en" }),
      signal: AbortSignal.timeout(55_000),
    });
  } catch {
    return NextResponse.json({ error: "Demo service unavailable" }, { status: 503 });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const wait = response.headers.get("Retry-After");
    return NextResponse.json({ error: data?.detail || "The demo did not open" }, { status: response.status, headers: wait ? { "Retry-After": wait } : undefined });
  }

  // The session this browser had until now ends, as with signing out.
  const previous = request.cookies.get(COOKIE_NAME)?.value;
  if (previous) {
    await fetch(`${BACKEND_URL}/auth/logout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: previous }),
      signal: AbortSignal.timeout(5_000),
    }).catch(() => {});
  }

  const { access_token, refresh_token, ...rest } = data;
  const res = NextResponse.json({ access_token, ...rest }, { status: 200 });
  res.cookies.set(COOKIE_NAME, refresh_token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: 60 * 60 * 24, // as long as the demo itself
  });
  res.headers.set("Cache-Control", "no-store, private");
  return res;
}
