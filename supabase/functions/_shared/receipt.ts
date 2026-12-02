export const productId = "littleplay_plus";
const basePlans = new Set(["weekly-prepaid", "quarterly", "annual"]);

interface LineItem {
  productId?: string;
  expiryTime?: string;
  offerDetails?: {basePlanId?: string};
  autoRenewingPlan?: {autoRenewEnabled?: boolean};
}

export interface PlayPurchase {
  subscriptionState: string;
  acknowledgementState?: string;
  externalAccountIdentifiers?: {obfuscatedExternalAccountId?: string};
  outOfAppPurchaseContext?: {expiredExternalAccountIdentifiers?: {obfuscatedExternalAccountId?: string}; expiredPurchaseToken?: string};
  linkedPurchaseToken?: string;
  lineItems?: LineItem[];
}

export function receipt(purchase: PlayPurchase) {
  // Deferred changes may include several line items. Only an item with an
  // expiry has actually taken effect. In pending purchases expiry can be absent.
  const matching = (purchase.lineItems ?? []).filter(item =>
    item.productId === productId && basePlans.has(item.offerDetails?.basePlanId ?? ""));
  const item = matching.filter(i => Number.isFinite(Date.parse(i.expiryTime ?? "")))
    .sort((a, b) => Date.parse(b.expiryTime!) - Date.parse(a.expiryTime!))[0] ?? matching[0];
  if (!item) return null;
  const pending = purchase.subscriptionState === "SUBSCRIPTION_STATE_PENDING";
  const abandoned = purchase.subscriptionState === "SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED";
  const entitled = ["SUBSCRIPTION_STATE_ACTIVE", "SUBSCRIPTION_STATE_IN_GRACE_PERIOD",
    "SUBSCRIPTION_STATE_CANCELED"].includes(purchase.subscriptionState);
  const accountId = purchase.externalAccountIdentifiers?.obfuscatedExternalAccountId ??
    purchase.outOfAppPurchaseContext?.expiredExternalAccountIdentifiers?.obfuscatedExternalAccountId ?? null;
  return {
    accountId, plan: item.offerDetails!.basePlanId!, until: item.expiryTime ?? null,
    entitled, pending, abandoned,
    autoRenews: item.autoRenewingPlan?.autoRenewEnabled === true,
    replaces: purchase.linkedPurchaseToken ?? purchase.outOfAppPurchaseContext?.expiredPurchaseToken ?? null,
    needsAcknowledgment: entitled && purchase.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING",
  };
}
