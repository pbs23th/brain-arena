/**
 * Portal builds run on the portal's domain and call the public API cross-origin. These endpoints use no
 * cookies, so any origin is fine. Admin endpoints are left out on purpose.
 */
export function isPublicApi(pathname: string): boolean {
  return pathname === "/api/rooms" || /^\/api\/rooms\/[A-Za-z0-9]{4,10}$/.test(pathname);
}

export function corsPreflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });
}

export function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  return new Response(response.body, { status: response.status, headers });
}
