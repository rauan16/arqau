import { NextResponse } from "next/server";

const BACKEND_URL = process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
/** A sleeping backend needs most of a minute to answer. The routes that use this allow 60 seconds in all. */
const PATIENCE = 55_000;
const PAUSE = 1_500;

/**
 * A POST from the website's server to the backend. A connection that fails is tried once more: the backend may just be starting.
 * Then it answers 503 (nothing there) or 504 (there, but too slow), so that the page can say which.
 */
export async function backendPost(path: string, headers: Record<string, string>, body: unknown): Promise<Response> {
  const signal = AbortSignal.timeout(PATIENCE);
  const send = () => fetch(`${BACKEND_URL}${path}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  try {
    return await send().catch(async (failure) => {
      if (signal.aborted) throw failure;
      await new Promise((done) => setTimeout(done, PAUSE));
      return send();
    });
  } catch {
    return signal.aborted
      ? NextResponse.json({ detail: "The backend did not answer in time" }, { status: 504 })
      : NextResponse.json({ detail: "The backend is unavailable" }, { status: 503 });
  }
}
