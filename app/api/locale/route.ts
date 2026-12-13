// Returns the visitor's country from Vercel's edge geolocation header so the
// site can open in the visitor's own language. No IP address is read, stored
// or returned, and no third-party service is called.
export const dynamic = "force-dynamic";

export function GET(req: Request) {
  const raw = (req.headers.get("x-vercel-ip-country") ?? "").toUpperCase().slice(0, 2);
  const country = /^[A-Z]{2}$/.test(raw) ? raw : null;
  return Response.json({ country }, { headers: { "cache-control": "private, no-store" } });
}
