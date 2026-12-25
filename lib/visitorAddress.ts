/**
 * Server only: tells the backend which visitor a sign-in request comes from, so that visitors do not share one limit.
 *
 * The address is read only on Vercel, which sets this header itself and overwrites whatever a visitor sends.
 * The backend believes it only together with the secret that both servers hold.
 */
export function visitorHeaders(request: Request): Record<string, string> {
  const secret = process.env.PROXY_SHARED_SECRET?.trim();
  const address = request.headers.get("x-vercel-forwarded-for")?.trim();
  if (!secret || !address || !process.env.VERCEL) return {};
  return { "X-Arqau-Visitor-Address": address, "X-Arqau-Proxy-Secret": secret };
}
