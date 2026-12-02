import {body, endpoint, HttpError, parentId} from "../_shared/http.ts";
import {verifyPurchase} from "../_shared/play.ts";

Deno.serve(endpoint(async request => {
  const user = await parentId(request);
  const {purchaseToken} = await body(request);
  if (typeof purchaseToken !== "string") throw new HttpError(400, "A Play purchase token is required.");
  return verifyPurchase(purchaseToken, user);
}));
