import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { AllowlistRepository } from "../data/allowlistRepo";
import { subscriptionConfig } from "../subscriptions/config";
import { DISCOVERY_FRESH_MS, loadDiscoveryCatalog, readCachedDiscovery, type DiscoveryResult } from "./discoveryCatalog";

export function useDiscoveryCatalog(repo: AllowlistRepository) {
  const [view, setView] = useState<DiscoveryResult>(() => {
    const snapshot = readCachedDiscovery(repo);
    return {snapshot, status: snapshot ? Date.now() - Date.parse(snapshot.fetched_at) >= DISCOVERY_FRESH_MS ? "stale" : "ready" : "unavailable"};
  });
  const [loading, setLoading] = useState(true);
  const [hasSettled, setHasSettled] = useState(false);
  const pending = useRef(false);
  const active = useRef(true);
  const refresh = useCallback(async (force = false) => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    try {
      const next = await loadDiscoveryCatalog(repo, subscriptionConfig, {force});
      if (active.current) setView(next);
    } finally {
      pending.current = false;
      if (active.current) { setLoading(false); setHasSettled(true); }
    }
  }, [repo]);
  useEffect(() => {
    active.current = true;
    void refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => { active.current = false; listener.remove(); };
  }, [refresh]);
  return {...view, loading, hasSettled, refresh: () => void refresh(true)};
}
