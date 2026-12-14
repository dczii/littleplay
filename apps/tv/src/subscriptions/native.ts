import { requireOptionalNativeModule } from "expo-modules-core";

export type StorePlan = { id: string; price: string };
export type PurchaseResult = {
  status: "purchased" | "pending" | "canceled";
  purchaseToken?: string;
};

type NativeSubscriptions = {
  available: boolean;
  signInGoogle(webClientId: string, nonce: string): Promise<string>;
  listPlans(): Promise<StorePlan[]>;
  purchasePlan(basePlanId: string, accountId: string): Promise<PurchaseResult>;
  restorePurchases(): Promise<string[]>;
};

function native(): NativeSubscriptions {
  const module = requireOptionalNativeModule<NativeSubscriptions>("LittlePlaySubscriptions");
  if (!module?.available) {
    throw new Error("Account sign-in and Google Play purchases require a subscription-enabled Android build.");
  }
  return module;
}

/** Pass the SHA-256 digest of the raw nonce used for the Supabase token exchange. */
export async function signInGoogle(webClientId: string, nonce: string): Promise<string> {
  const module = requireOptionalNativeModule<NativeSubscriptions>("LittlePlaySubscriptions");
  if (!module?.signInGoogle) throw new Error("Update LittlePlay to sign in with Google.");
  return module.signInGoogle(webClientId, nonce);
}

export async function listPlans(): Promise<StorePlan[]> {
  return native().listPlans();
}

export async function purchasePlan(basePlanId: string, accountId: string): Promise<PurchaseResult> {
  return native().purchasePlan(basePlanId, accountId);
}

export async function restorePurchases(): Promise<string[]> {
  return native().restorePurchases();
}
