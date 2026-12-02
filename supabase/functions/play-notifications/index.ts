import {createRemoteJWKSet} from "npm:jose@6.1.2";
import {bearer, body, endpoint, env, HttpError} from "../_shared/http.ts";
import {packageName, verifyPurchase} from "../_shared/play.ts";
import {verifyPush} from "../_shared/push.ts";

const keys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
Deno.serve(endpoint(async request => {
  const token = bearer(request);
  const audience = env("LITTLEPLAY_PUBSUB_AUDIENCE");
  const expectedEmail = env("LITTLEPLAY_PUBSUB_EMAIL");
  await verifyPush(token, keys, audience, expectedEmail);
  const envelope = await body(request);
  let notification;
  try {
    const message = envelope.message as {data: string};
    notification = JSON.parse(atob(message.data));
  } catch { throw new HttpError(400, "Invalid Play notification."); }
  if (notification?.packageName === packageName) {
    const purchaseToken = notification.subscriptionNotification?.purchaseToken ??
      (notification.voidedPurchaseNotification?.productType === 1
        ? notification.voidedPurchaseNotification.purchaseToken : null);
    if (typeof purchaseToken === "string") await verifyPurchase(purchaseToken, null);
  }
  return {received: true};
}));
