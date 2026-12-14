import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import type { SqliteKv } from "../data/sqliteKv";
import { readLocal } from "./access";
import {
  settingsKey, syncBackup, type BackupBase, type BackupChoice, type BackupConflicts,
  type BackupSettings, type BackupShow, type BackupTimes,
} from "./backup";
import { readBackup, writeBackup } from "./backend";

/** Local access to the synced settings. Everything else stays on the device. */
export type BackupAccess = {
  /** Rendered settings, used to notice a change. */
  backupSettings: BackupSettings | null;
  /** Live settings, read at the moment of syncing. */
  readSettings: () => BackupSettings | null;
  applyTimes: (times: BackupTimes) => string | null;
  applyShows: (shows: BackupShow[]) => void;
};

const baseKey = (account: string) => "backup.base." + account;

export function useBackup(account: string | null, kv: SqliteKv | null, access: BackupAccess, refresh: boolean) {
  const [conflicts, setConflicts] = useState<BackupConflicts>({});
  const [status, setStatus] = useState("");
  const queue = useRef(Promise.resolve());
  const version = useRef(0);
  const { backupSettings: local, readSettings, applyTimes, applyShows } = access;
  const localKey = local && settingsKey(local);

  const sync = useCallback((choice?: BackupChoice) => {
    if (!account || !kv) return Promise.resolve();
    const id = ++version.current;
    const active = () => id === version.current;
    setStatus("Saving…");
    queue.current = queue.current.then(async () => {
      if (!active()) return;
      const found = await syncBackup({
        read: () => readBackup(account),
        write: (settings, revision) => writeBackup(account, settings, revision),
        local: readSettings,
        base: () => readLocal<BackupBase>(kv, baseKey(account)) ?? {},
        saveBase: (base) => kv.set(baseKey(account), JSON.stringify(base)),
        applyTimes,
        applyShows,
        active,
      }, choice);
      if (!active()) return;
      if (!found) return setStatus("");
      setConflicts(found);
      setStatus(found.times || found.shows ? "Choose what to keep" : "Saved");
    }).catch(() => {
      if (active()) setStatus("Saved on this device only");
    });
    return queue.current;
  }, [account, kv, readSettings, applyTimes, applyShows]);

  useEffect(() => {
    setConflicts({});
    if (!account) setStatus("");
    return () => { ++version.current; };
  }, [account]);

  // Runs on sign-in and after each local change.
  useEffect(() => {
    if (localKey) void sync();
  }, [localKey, sync]);

  useEffect(() => {
    if (refresh) void sync();
  }, [refresh, sync]);

  // Coming back to the app also retries a save that failed offline.
  useEffect(() => {
    if (!account) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active" && readSettings()) void sync();
    });
    return () => listener.remove();
  }, [account, readSettings, sync]);

  /** Signing in again must ask before replacing anything, so drop the last agreement. */
  const forget = useCallback(() => {
    ++version.current;
    if (account) kv?.delete(baseKey(account));
  }, [account, kv]);

  return { conflicts, status, local, sync, forget };
}
