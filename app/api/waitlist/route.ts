import { NextRequest, NextResponse } from "next/server";
import { backendPost } from "@/lib/backendPost";
import { validateCsrfOrigin, createCsrfErrorResponse } from "@/lib/csrf";
import { visitorHeaders } from "@/lib/visitorAddress";

// A sleeping backend needs about a minute to answer its first request.
export const maxDuration = 60;

/** Puts an address on the Early Access list. Anything but a confirmed save is an error. */
export async function POST(request: NextRequest) {
  const csrf = validateCsrfOrigin(request);
  if (!csrf.valid) return createCsrfErrorResponse(csrf.error || "Invalid origin");

  const body = await request.json().catch(() => null);
  if (typeof body?.email !== "string") return NextResponse.json({ error: "Email required" }, { status: 400 });

  const response = await backendPost("/waitlist", visitorHeaders(request), { email: body.email, language: body.language === "en" ? "en" : "ru" });
  const data = await response.json().catch(() => null);
  if (response.ok && data?.status === "received") return NextResponse.json({ status: "received" });
  const wait = response.headers.get("Retry-After");
  return NextResponse.json({ error: "The request was not saved" }, {
    status: response.ok ? 502 : response.status, headers: wait ? { "Retry-After": wait } : undefined,
  });
}
