import { afterEach, expect, it, vi } from "vitest";
import { Collector, type Action } from "../analytics/collector";
import { createMemorySqlExecutor, SqliteKv } from "../data/sqliteKv";
import { validBatch } from "../../../../supabase/functions/analytics-ingest/validate";

afterEach(() => vi.useRealTimers());

it("collects reminder actions only after separate usage-sharing consent and accepts only closed dimensions", async () => {
  vi.useFakeTimers();
  const kv = new SqliteKv(createMemorySqlExecutor());
  const send = vi.fn(async (_body: string, _signal: AbortSignal) => 204);
  const collector = new Collector(() => crypto.randomUUID(), send, "touch");
  const reminderActions: Action[] = ["reminders.on", "reminders.off", "reminders.opened"];
  collector.init(kv, true);
  reminderActions.forEach((action) => collector.action(action));
  await collector.flush();
  expect(send).not.toHaveBeenCalled();

  expect(collector.consent(true)).toBe(true);
  reminderActions.forEach((action) => collector.action(action));
  await collector.flush();
  const batch = JSON.parse(send.mock.calls[0][0]);
  expect(validBatch(batch, Date.now())).toBe(true);
  expect(batch.rows.map((row: { metric: { action: Action } }) => row.metric.action)).toEqual(reminderActions);
  expect(batch.rows).toHaveLength(3);
  for (const row of batch.rows) expect(Object.keys(row.metric).sort()).toEqual(["action", "input", "kind"]);
  batch.rows[0].metric.lastVisit = Date.now();
  expect(validBatch(batch, Date.now())).toBe(false);
  collector.consent(false);
});
