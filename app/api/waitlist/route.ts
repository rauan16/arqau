import { NextRequest, NextResponse } from "next/server";
import { validateCsrfOrigin, createCsrfErrorResponse } from "@/lib/csrf";
import { visitorHeaders } from "@/lib/visitorAddress";

const BACKEND_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// A sleeping backend needs about a minute to answer its first request.
export const maxDuration = 60;

/** Puts an address on the Early Access list. Anything but a confirmed save is an error. */
export async function POST(request: NextRequest) {
  const csrf = validateCsrfOrigin(request);
  if (!csrf.valid) return createCsrfErrorResponse(csrf.error || "Invalid origin");

  const body = await request.json().catch(() => null);
  if (typeof body?.email !== "string") return NextResponse.json({ error: "Email required" }, { status: 400 });

  try {
    const response = await fetch(`${BACKEND_URL}/waitlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...visitorHeaders(request) },
      body: JSON.stringify({ email: body.email, language: body.language === "en" ? "en" : "ru" }),
      signal: AbortSignal.timeout(55_000),
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data?.status === "received") return NextResponse.json({ status: "received" });
    const wait = response.headers.get("Retry-After");
    return NextResponse.json({ error: "The request was not saved" }, {
      status: response.ok ? 502 : response.status, headers: wait ? { "Retry-After": wait } : undefined,
    });
  } catch {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }
}
