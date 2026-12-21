import { validBatch } from "./validate.ts";

const reply = (status: number) => new Response(null, { status });
// A per-worker ceiling limits bursts without storing client IPs. Set a global gateway limit too.
let minute = -1;
let requests = 0;
Deno.serve(async (request) => {
  const url = Deno.env.get("SUPABASE_URL");
  const flag = Deno.env.get("ANALYTICS_INGEST_ENABLED");
  const enabled = flag === undefined ? url === "https://makgzskniglyqephoexg.supabase.co" : flag === "true";
  if (!enabled) return reply(410);
  // Signed-out installs use the project publishable key. This is not user authentication.
  const key = request.headers.get("apikey");
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}");
  if (!key || !Object.values(keys).includes(key)) return reply(401);
  if (request.method !== "POST" || !request.body) return reply(405);
  const current = Math.floor(Date.now() / 60000);
  if (minute !== current) {
    minute = current;
    requests = 0;
  }
  if (++requests > 120) return reply(429);
  let batch: unknown;
  try {
    const buffer = new Uint8Array(32768);
    let offset = 0;
    for await (const chunk of request.body) {
      if (chunk.length + offset > buffer.length) return reply(413);
      buffer.set(chunk, offset);
      offset += chunk.length;
    }
    batch = JSON.parse(new TextDecoder().decode(buffer.subarray(0, offset)));
  } catch {
    return reply(400);
  }
  if (!validBatch(batch, Date.now())) return reply(400);
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !url) return reply(503);
  try {
    const response = await fetch(url + "/rest/v1/rpc/ingest_analytics", {
      method: "POST",
      headers: { apikey: secret, Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify({ batch_id: batch.id, counters: batch.rows }),
    });
    await response.body?.cancel();
    return reply(response.ok ? 204 : 503);
  } catch {
    return reply(503);
  }
});
