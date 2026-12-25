import { NextRequest, NextResponse } from "next/server";
import { validateCsrfOrigin, createCsrfErrorResponse } from "@/lib/csrf";
import { visitorHeaders } from "@/lib/visitorAddress";

const BACKEND_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const COOKIE_NAME = "arqau_refresh";
const COOKIE_PATH = "/api/auth";

function getCookieOptions(isProduction: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: "lax" as const,
    path: COOKIE_PATH,
    maxAge: 60 * 60 * 24 * 14,
  };
}

export async function POST(request: NextRequest) {
  const csrf = validateCsrfOrigin(request);
  if (!csrf.valid) {
    return createCsrfErrorResponse(csrf.error || "Invalid origin");
  }

  let body: { email: string; password: string; name?: string; invitation?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { email, password, name, invitation } = body;
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  try {
    const response = await fetch(`${BACKEND_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...visitorHeaders(request) },
      body: JSON.stringify({ email, password, name, invitation }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const detail = data?.detail || data?.message || "Registration failed";
      const wait = response.headers.get("Retry-After");
      return NextResponse.json({ error: detail }, { status: response.status, headers: wait ? { "Retry-After": wait } : undefined });
    }

    const { access_token, refresh_token, ...rest } = data;
    const isProduction = process.env.NODE_ENV === "production";

    const res = NextResponse.json({ access_token, ...rest }, { status: 200 });
    if (refresh_token) {
      res.cookies.set(COOKIE_NAME, refresh_token, getCookieOptions(isProduction));
    }
    res.headers.set("Cache-Control", "no-store, private");
    return res;
  } catch {
    return NextResponse.json({ error: "Authentication service unavailable" }, { status: 503 });
  }
}