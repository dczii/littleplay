import { backupWrite } from "./backup";
import { useCallback, useEffect, useRef, useState } from "react";
import type { TimerPolicy } from "@littleplay/core";
import { subscriptionBackend, type Backup } from "./backend";

export function useBackup(account: string | null, policy?: TimerPolicy) {
  const [saved, setSaved] = useState<Backup | null>(null);
  const [status, setStatus] = useState("");
  const previous = useRef<string | null>(null);
  const queue = useRef(Promise.resolve());
  const version = useRef(0);
  const watch = policy?.watchDurationMs;
  const rest = policy?.restDurationMs;
  const sync = useCallback((previousAccount: string | null) => {
    if (!account || !watch || !rest) return Promise.resolve();
    const { row, ignoreDuplicates } = backupWrite(previousAccount, account, watch, rest);
    const id = ++version.current;
    setStatus("Saving…");
    queue.current = queue.current.then(async () => {
      if (id !== version.current) return;
      const table = subscriptionBackend().from("timer_backups");
      const { error } = await table.upsert(row, { ignoreDuplicates });
      if (error) throw error;
      const result = await table.select("*").eq("user_id", account).single();
      if (result.error) throw result.error;
      if (id !== version.current) return;
      const remote = result.data;
      setSaved(remote);
      setStatus(remote.watch_minutes === row.watch_minutes && remote.rest_minutes === row.rest_minutes
        ? "Saved" : "Choose which times to keep");
    }).catch(() => {
      if (id === version.current) setStatus("Saved locally only");
    });
    return queue.current;
  }, [account, watch, rest]);

  useEffect(() => {
    if (!account || !watch || !rest) {
      ++version.current;
      previous.current = null;
      setSaved(null);
      setStatus("");
      return;
    }
    // Insert on first connection without overwriting another device's settings.
    const previousAccount = previous.current;
    previous.current = account;
    void sync(previousAccount);
  }, [account, watch, rest, sync]);

  return { saved: saved?.user_id === account ? saved : null, status, save: () => sync(account) };
}
