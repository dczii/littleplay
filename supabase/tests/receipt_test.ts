import {receipt, productId, type PlayPurchase} from "../functions/_shared/receipt.ts";

const active: PlayPurchase = {
  subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
  acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
  externalAccountIdentifiers: {obfuscatedExternalAccountId: "parent"},
  lineItems: [{productId, expiryTime: "2027-06-01T00:00:00Z", offerDetails: {basePlanId: "quarterly"},
    autoRenewingPlan: {autoRenewEnabled: true}}],
};

function assert(condition: boolean) { if (!condition) throw Error("Assertion failed"); }
Deno.test("active, grace, and canceled-but-paid subscriptions retain their paid-through date", () => {
  for (const state of ["ACTIVE", "IN_GRACE_PERIOD", "CANCELED"]) {
    const result = receipt({...active, subscriptionState: "SUBSCRIPTION_STATE_" + state})!;
    assert(result.entitled && result.accountId === "parent" && result.until === "2027-06-01T00:00:00Z");
  }
  for (const state of ["ON_HOLD", "PAUSED", "EXPIRED", "PENDING", "PENDING_PURCHASE_CANCELED"]) {
    assert(!receipt({...active, subscriptionState: "SUBSCRIPTION_STATE_" + state})!.entitled);
  }
});
Deno.test("prepaid top-up supersedes its source token", () => {
  const result = receipt({...active, linkedPurchaseToken: "older",
    lineItems: [{productId, expiryTime: "2027-06-01T00:00:00Z", offerDetails: {basePlanId: "weekly-prepaid"}}]})!;
  assert(result.entitled && !result.autoRenews && result.needsAcknowledgment && result.replaces === "older");
});
Deno.test("unrecognized products and plans cannot unlock access", () => {
  assert(receipt({...active, lineItems: [{productId: "other", offerDetails: {basePlanId: "annual"}}]}) === null);
  assert(receipt({...active, lineItems: [{productId, offerDetails: {basePlanId: "other"}}]}) === null);
});
Deno.test("deferred plan without expiry does not replace currently effective plan", () => {
  const result = receipt({...active, lineItems: [{productId, offerDetails: {basePlanId: "annual"}}, ...active.lineItems!]});
  assert(result?.plan === "quarterly");
});
