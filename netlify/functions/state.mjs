import { getStore } from "@netlify/blobs";

export default async (req) => {
  const store = getStore("supporthero");

  if (req.method === "GET") {
    const data = await store.get("state", { type: "json" });
    return Response.json(data ?? null, { headers: { "Cache-Control": "no-store" } });
  }

  if (req.method === "PUT") {
    let body;
    try { body = await req.json(); } catch { return new Response("Ugyldig JSON", { status: 400 }); }
    if (!body || !Array.isArray(body.devs) || !Array.isArray(body.history)) {
      return new Response("Ugyldigt format", { status: 400 });
    }
    await store.setJSON("state", { devs: body.devs, history: body.history });
    return Response.json({ ok: true });
  }

  return new Response("Method not allowed", { status: 405 });
};

export const config = { path: "/api/state" };
