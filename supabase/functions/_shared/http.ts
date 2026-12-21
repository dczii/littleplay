export class HttpError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new HttpError(503, "Service configuration is incomplete.");
  return value;
}

export function bearer(request: Request): string {
  const match = /^Bearer (\S+)$/i.exec(request.headers.get("Authorization") ?? "");
  if (!match) throw new HttpError(401, "Authentication required.");
  return match[1];
}

/** Compares a caller's secret without stopping at the first different character. */
export function sameSecret(given: string, expected: string): boolean {
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let difference = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) difference |= (a[i] ?? 0) ^ b[i];
  return difference === 0 && b.length > 0;
}

export async function body(request: Request): Promise<Record<string, unknown>> {
  try {
    const text = await request.text();
    if (text.length > 32768) throw new Error();
    const data = JSON.parse(text);
    if (!data || Array.isArray(data) || typeof data !== "object") throw new Error();
    return data;
  } catch {
    throw new HttpError(400, "Invalid request.");
  }
}

export function endpoint(fn: (request: Request) => Promise<unknown>) {
  return async (request: Request) => {
    const headers = {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
    };
    if (request.method === "OPTIONS") return new Response(null, {headers, status: 204});
    try {
      if (request.method !== "POST") throw new HttpError(405, "POST required.");
      return Response.json(await fn(request), {headers});
    } catch (error) {
      const known = error instanceof HttpError;
      // Do not log Google credentials, device codes, receipts, or raw remote responses.
      if (!known || error.status >= 500) console.error("Subscription request failed", new URL(request.url).pathname);
      return Response.json({error: known ? error.message : "Service temporarily unavailable."},
        {status: known ? error.status : 503, headers});
    }
  };
}

export async function parentId(request: Request): Promise<string> {
  const response = await fetch(env("SUPABASE_URL") + "/auth/v1/user", {
    headers: {apikey: env("SUPABASE_ANON_KEY"), Authorization: "Bearer " + bearer(request)},
  });
  if (!response.ok) {
    if (response.status >= 500) throw new HttpError(503, "Account service unavailable.");
    throw new HttpError(401, "Please sign in again.");
  }
  const user = await response.json();
  if (typeof user.id !== "string" ||
      !user.identities?.some((i: {provider?: string}) => i.provider === "google")) {
    throw new HttpError(403, "A Google parent account is required.");
  }
  return user.id;
}

export function adminHeaders() {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  return {apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json"};
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const response = await fetch(env("SUPABASE_URL") + "/rest/v1/rpc/" + name, {
    method: "POST", headers: adminHeaders(), body: JSON.stringify(args),
  });
  if (!response.ok) throw new HttpError(503, "Subscription database unavailable.");
  const result = await response.text();
  return JSON.parse(result || "null") as T;
}
