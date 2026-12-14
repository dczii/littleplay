import type { Backup } from "./backend";

export function backupWrite(previous: string | null, account: string, watch: number, rest: number) {
  const row: Backup = { user_id: account, watch_minutes: watch / 60000, rest_minutes: rest / 60000 };
  return { row, ignoreDuplicates: account !== previous };
}
