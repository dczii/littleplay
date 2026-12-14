import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import * as Crypto from "expo-crypto";
import type { Session } from "@supabase/supabase-js";
import type { SqliteKv } from "../data/sqliteKv";
import { deviceTime } from "../time/deviceTime";
import { enrollmentKey, readLocal, type AccessCheck } from "./access";
import { subscriptionsEnabled, subscriptionConfig } from "./config";
import {
  deleteAccount, pollTvSignIn, readAccess, signInParent, startTvSignIn,
  subscriptionBackend, verifyPurchase, type TvPair,
} from "./backend";
import { restorePurchases, signInGoogle } from "./native";

function accessKey(account: string) {
  return "subscriptions.access." + account;
}

export function useSubscription(kv: SqliteKv | null) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(subscriptionsEnabled);
  const [startupError, setStartupError] = useState<string | null>(null);
  const [check, setCheck] = useState<AccessCheck | null>(null);
  const [pair, setPair] = useState<TvPair | null>(null);
  const accountRef = useRef<string | null>(null);
  const request = useRef(0);
  const expectedRef = useRef<string | undefined>(undefined);
  const signInAttempt = useRef(0);
  const pendingPair = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const refresh = useCallback(async (startTrial = false) => {
    const account = accountRef.current;
    if (!kv || !account) return;
    const sequence = ++request.current;
    const access = await readAccess(startTrial);
    if (accountRef.current !== account || sequence !== request.current) return;
    const result = { access, clock: deviceTime() };
    kv.set(accessKey(account), JSON.stringify(result));
    setCheck(result);
  }, [kv]);

  const restore = useCallback(async (automatic = false) => {
    const account = accountRef.current;
    if (!account) return 0;
    const tokens = await restorePurchases();
    if (accountRef.current !== account) return 0;
    const verified = await Promise.allSettled(tokens.map(verifyPurchase));
    if (accountRef.current !== account) return 0;
    await refresh();
    const count = verified.filter((result) => result.status === "fulfilled" && !result.value.pending).length;
    if (!automatic && count === 0) {
      const failure = verified.find((result) => result.status === "rejected");
      if (failure?.status === "rejected") throw failure.reason;
    }
    return count;
  }, [refresh]);

  useEffect(() => {
    if (!kv || (!subscriptionsEnabled && (!subscriptionConfig.url || !subscriptionConfig.key))) return;
    try {
      const { auth } = subscriptionBackend();
      const { data: { subscription } } = auth.onAuthStateChange((_event, next) => {
        const userId = next?.user.id ?? null;
        if (userId && expectedRef.current && userId !== expectedRef.current) return;
        if (userId !== accountRef.current) {
          ++request.current;
          accountRef.current = userId;
          if (subscriptionsEnabled && userId) kv.set(enrollmentKey, userId);
          setCheck(subscriptionsEnabled && userId ? readLocal(kv, accessKey(userId)) : null);
        }
        setSession(next);
        setLoading(false);
      });
      return () => subscription.unsubscribe();
    } catch (error) {
      setStartupError(error instanceof Error ? error.message : "Parent accounts are unavailable.");
      setLoading(false);
    }
  }, [kv]);

  const accountId = session?.user.id ?? null;
  useEffect(() => {
    if (!subscriptionsEnabled || !accountId) return;
    const sync = () => {
      void refresh().catch(() => {});
      void restore(true).catch(() => {});
    };
    sync();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    return () => listener.remove();
  }, [accountId, refresh, restore]);

  const cancelSignIn = useCallback(() => {
    ++signInAttempt.current;
    clearTimeout(pendingPair.current);
    setPair(null);
  }, []);

  useEffect(() => () => {
    ++signInAttempt.current;
    clearTimeout(pendingPair.current);
  }, []);

  async function signIn(onError: (message: string) => void, onComplete: (accountId: string) => void, expectedAccount?: string) {
    const attempt = ++signInAttempt.current;
    clearTimeout(pendingPair.current);
    async function finish(token: string, nonce?: string) {
      if (attempt !== signInAttempt.current) return;
      expectedRef.current = expectedAccount;
      try {
        const signedIn = await signInParent(token, nonce);
        if (!signedIn) throw new Error("Google sign-in failed. Try again.");
        if (expectedAccount && signedIn.user.id !== expectedAccount) {
          if (session) {
            await subscriptionBackend().auth.setSession(session);
          } else {
            await subscriptionBackend().auth.signOut({ scope: "local" });
          }
          throw new Error("Choose the Google account already linked to this device.");
        }
        if (attempt !== signInAttempt.current) return;
        setPair(null);
        onComplete(signedIn.user.id);
      } finally {
        expectedRef.current = undefined;
      }
    }
    if (!Platform.isTV) {
      if (!subscriptionConfig.googleClientId) throw new Error("Google sign-in is unavailable on this build.");
      const nonce = Crypto.randomUUID();
      const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
      await finish(await signInGoogle(subscriptionConfig.googleClientId, digest), nonce);
      return;
    }

    const details = await startTvSignIn();
    if (attempt !== signInAttempt.current) return;
    setPair(details);
    const started = deviceTime().elapsedRealtimeMs;
    async function poll(interval: number) {
      if (attempt !== signInAttempt.current) return;
      try {
        if (deviceTime().elapsedRealtimeMs - started >= details.expiresIn * 1000) {
          throw new Error("The sign-in code expired. Generate a new one.");
        }
        const result = await pollTvSignIn(details.handle);
        if (attempt !== signInAttempt.current) return;
        if ("idToken" in result) {
          await finish(result.idToken);
          return;
        }
        pendingPair.current = setTimeout(() => void poll(result.interval ?? interval), 1000 * (result.interval ?? interval));
      } catch (error) {
        if (attempt === signInAttempt.current) {
          setPair(null);
          onError(error instanceof Error ? error.message : "Google sign-in failed. Try again.");
        }
      }
    }
    pendingPair.current = setTimeout(() => void poll(details.interval), 1000 * details.interval);
  }

  async function signOut(remove = false) {
    if (remove) await deleteAccount();
    const account = accountRef.current;
    if (kv && account) kv.delete(accessKey(account));
    const { error } = await subscriptionBackend().auth.signOut({ scope: "local" });
    if (error && !remove) throw error;
    if (remove && accountRef.current === account) {
      accountRef.current = null;
      setSession(null);
      setCheck(null);
    }
  }

  return {
    accountId, email: session?.user.email, loading, startupError, check, pair,
    signIn, cancelSignIn, signOut, refresh, restore,
  };
}
