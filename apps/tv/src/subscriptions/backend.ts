import "react-native-url-polyfill/auto";
import { createClient, FunctionsHttpError, processLock } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { parseShows, type RemoteBackup } from "./backup";
import { subscriptionConfig } from "./config";

export type Access = {
  trialEndsAt: string | null;
  paidUntil: string | null;
  plan: string | null;
  autoRenews: boolean;
  serverTime: string;
};

export type TvPair = {
  verificationUrl: string;
  userCode: string;
  handle: string;
  interval: number;
  expiresIn: number;
};

type TvPoll = { pending: true; interval?: number } | { idToken: string };

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };
type Backup = {
  user_id: string;
  watch_minutes: number;
  rest_minutes: number;
  shows: Json | null;
  revision: number;
};
type Database = {
  public: {
    Tables: {
      app_release: { Row: { version_code: number }; Insert: never; Update: never; Relationships: [] };
      timer_backups: { Row: Backup; Insert: Backup; Update: Partial<Backup>; Relationships: [] };
    };
    Views: Record<never, never>;
    Functions: Record<"get_access" | "start_trial", { Args: Record<never, never>; Returns: Access }>;
  };
};
let client: ReturnType<typeof createClient<Database>> | undefined;

export function subscriptionBackend() {
  if (!subscriptionConfig.url || !subscriptionConfig.key) {
    throw new Error("Parent accounts are unavailable on this build.");
  }
  return client ??= createClient<Database>(subscriptionConfig.url, subscriptionConfig.key, {
    auth: {
      storage: {
        getItem: SecureStore.getItemAsync,
        setItem: SecureStore.setItemAsync,
        removeItem: SecureStore.deleteItemAsync,
      },
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      lock: processLock,
    },
  });
}

async function invoke<T>(name: string, body: Record<string, unknown>) {
  const { data, error } = await subscriptionBackend().functions.invoke<T>(name, { body });
  if (error instanceof FunctionsHttpError) {
    const details = await error.context.json().catch(() => null);
    throw new Error(details?.error ?? "LittlePlay could not complete the request.");
  }
  if (error) throw error;
  return data as T;
}

export function startTvSignIn() {
  return invoke<TvPair>("tv-auth", { action: "start" });
}

export function pollTvSignIn(handle: string) {
  return invoke<TvPoll>("tv-auth", { action: "poll", handle });
}

export async function signInParent(token: string, nonce?: string) {
  const { data, error } = await subscriptionBackend().auth.signInWithIdToken({
    provider: "google", token, nonce,
  });
  if (error) throw error;
  return data.session;
}

export async function readAccess(startTrial = false): Promise<Access> {
  const { data, error } = await subscriptionBackend().rpc(startTrial ? "start_trial" : "get_access");
  if (error) throw error;
  return data as Access;
}

/** Newest version code live on Google Play. Readable without an account. */
export async function readLatestVersionCode(): Promise<number | null> {
  const { data, error } = await subscriptionBackend().from("app_release").select("version_code").maybeSingle();
  if (error) throw error;
  return data?.version_code ?? null;
}

export async function readBackup(account: string): Promise<RemoteBackup | null> {
  const { data, error } = await subscriptionBackend().from("timer_backups")
    .select("*").eq("user_id", account).maybeSingle();
  if (error) throw error;
  return data && {
    times: { watch: data.watch_minutes, rest: data.rest_minutes },
    shows: parseShows(data.shows),
    revision: data.revision,
  };
}

export async function writeBackup(account: string, settings: RemoteBackup, revision: number | null) {
  const row: Backup = {
    user_id: account,
    watch_minutes: settings.times.watch,
    rest_minutes: settings.times.rest,
    shows: settings.shows,
    revision: settings.revision,
  };
  const table = subscriptionBackend().from("timer_backups");
  const { data, error } = revision === null
    ? await table.upsert(row, { ignoreDuplicates: true }).select("revision")
    : await table.update(row).eq("user_id", account).eq("revision", revision).select("revision");
  if (error) throw error;
  return data.length > 0;
}

export function verifyPurchase(purchaseToken: string) {
  return invoke<{ pending: boolean }>("verify-purchase", { purchaseToken });
}

export function deleteAccount() {
  return invoke("delete-account", {});
}
