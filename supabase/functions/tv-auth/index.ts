import {body, endpoint, env, HttpError, rpc} from "../_shared/http.ts";

const google = "https://oauth2.googleapis.com";
const form = (fields: Record<string, string>) => ({method: "POST", body: new URLSearchParams(fields)});

Deno.serve(endpoint(async request => {
  const data = await body(request);
  const client = env("LITTLEPLAY_GOOGLE_TV_CLIENT_ID");
  if (data.action === "start") {
    const source = request.headers.get("cf-connecting-ip")?.slice(0, 64) ?? null;
    if (!await rpc<boolean>("reserve_tv_start", {p_source: source})) {
      throw new HttpError(429, "Too many sign-in attempts. Try again in a minute.");
    }
    const res = await fetch(google + "/device/code", form({client_id: client, scope: "email profile"}));
    if (!res.ok) throw new HttpError(res.status === 429 ? 429 : 503, "Google sign-in is temporarily unavailable.");
    const {device_code, user_code, verification_url, expires_in, interval = 5} = await res.json();
    if (!device_code || !user_code || !verification_url || !(expires_in > 0)) {
      throw new HttpError(502, "Unexpected response from Google.");
    }
    const handle = crypto.randomUUID();
    await rpc("save_tv_pair", {p_handle: handle, p_code: device_code, p_seconds: expires_in, p_interval: interval});
    return {verificationUrl: verification_url, userCode: user_code, handle, interval, expiresIn: expires_in};
  }
  if (data.action !== "poll" || typeof data.handle !== "string" || data.handle.length !== 36) {
    throw new HttpError(400, "Invalid pairing request.");
  }
  const args = {p_handle: data.handle};
  const pair = await rpc<{pending?: boolean; code?: string; interval?: number} | null>("poll_tv_pair", args);
  if (!pair) throw new HttpError(410, "Sign-in code expired. Start again.");
  if (!pair.code) return {pending: true};
  const response = await fetch(google + "/token", form({
    client_id: client, client_secret: env("LITTLEPLAY_GOOGLE_TV_CLIENT_SECRET"),
    device_code: pair.code, grant_type: "urn:ietf:params:oauth:grant-type:device_code",
  }));
  const result = await response.json();
  if (result.error === "authorization_pending") return {pending: true};
  if (result.error === "slow_down") {
    await rpc("finish_tv_pair", {...args, p_slow: true});
    return {pending: true, interval: (pair.interval ?? 5) + 5};
  }
  if (!response.ok && response.status >= 500) throw new HttpError(503, "Google is temporarily unavailable.");
  await rpc("finish_tv_pair", {...args, p_slow: false});
  if (!response.ok || !result.id_token) throw new HttpError(410, "Sign-in was declined or expired. Start again.");
  return {idToken: result.id_token};
}));
