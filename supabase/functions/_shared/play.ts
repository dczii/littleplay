import {importPKCS8, SignJWT} from "npm:jose@6.1.2";
import {env, HttpError, rpc} from "./http.ts";
import {productId, receipt, type PlayPurchase} from "./receipt.ts";
import {readProductionTrack} from "./release.ts";

export const packageName = "com.littleplay.tv";
const app = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/" + packageName;
const endpoint = app + "/purchases";
let googleAccess: {value: string; expires: number} | undefined;

async function accessToken(): Promise<string> {
  if (googleAccess && googleAccess.expires > Date.now() + 60000) return googleAccess.value;
  const account = JSON.parse(env("LITTLEPLAY_PLAY_SERVICE_ACCOUNT_JSON"));
  const key = await importPKCS8(account.private_key, "RS256");
  const tokenUrl = "https://oauth2.googleapis.com/token";
  const assertion = await new SignJWT({scope: "https://www.googleapis.com/auth/androidpublisher"})
    .setProtectedHeader({alg: "RS256", kid: account.private_key_id})
    .setIssuer(account.client_email).setAudience(tokenUrl).setIssuedAt().setExpirationTime("5m").sign(key);
  const response = await fetch(tokenUrl, {method: "POST", body: new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion,
  })});
  if (!response.ok) throw new HttpError(503, "Play verification unavailable.");
  const result = await response.json();
  googleAccess = {value: result.access_token, expires: Date.now() + result.expires_in * 1000};
  return googleAccess.value;
}

/** The production track as Google Play has it now. */
export async function productionTrack() {
  return readProductionTrack(app, await accessToken());
}

export async function verifyPurchase(token: string, claimant: string | null) {
  if (!token || token.length > 4096) throw new HttpError(400, "Invalid purchase token.");
  const version = await rpc<number>("begin_play_check");
  const headers = {Authorization: "Bearer " + await accessToken()};
  const id = encodeURIComponent(token);
  const response = await fetch(endpoint + "/subscriptionsv2/tokens/" + id, {headers});
  if (!response.ok) {
    if (response.status === 404 || response.status === 410) {
      // Play drops expired tokens after its retention period. They confer no new access.
      if (!claimant) return {pending: false};
      throw new HttpError(404, "This Play purchase could not be restored.");
    }
    throw new HttpError(503, "Google Play verification is temporarily unavailable.");
  }
  const purchase: PlayPurchase = await response.json();
  const item = receipt(purchase);
  if (!item) {
    if (!claimant) return {pending: false}; // Notifications can include other Play products.
    throw new HttpError(400, "Unsupported subscription product or plan.");
  }
  if (claimant && item.accountId && claimant !== item.accountId) {
    throw new HttpError(403, "This purchase belongs to a different parent account.");
  }
  if (item.pending || item.abandoned) return {pending: item.pending};
  if (!item.until) throw new HttpError(503, "Purchase expiry is unavailable.");
  const result = await rpc<string>("record_play_check", {
    p_token: token, p_parent: item.accountId, p_claimant: claimant, p_plan: item.plan,
    p_entitled: item.entitled, p_until: item.until, p_renews: item.autoRenews,
    p_version: version, p_replaces: item.replaces,
  });
  if (result === "unbound") {
    if (claimant) throw new HttpError(403, "Purchase could not be linked to this parent account.");
    return {pending: false};
  }
  if (result === "applied" && item.needsAcknowledgment) {
    const ack = await fetch(endpoint + "/subscriptions/" + productId + "/tokens/" + id + ":acknowledge",
      {method: "POST", headers: {...headers, "Content-Type": "application/json"}, body: "{}"});
    if (!ack.ok) throw new HttpError(503, "Purchase acknowledgment is pending. Please restore purchases.");
  }
  return {pending: false};
}
