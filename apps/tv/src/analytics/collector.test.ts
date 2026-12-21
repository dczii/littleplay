import { afterEach, expect, it, vi } from "vitest";
import { createMemorySqlExecutor, SqliteKv } from "../data/sqliteKv";
import { Collector } from "./collector";

function fixture() {
  vi.useFakeTimers();
  const db = new SqliteKv(createMemorySqlExecutor());
  const send = vi.fn(async (_body: string, _signal: AbortSignal) => 204);
  const client = new Collector(() => crypto.randomUUID(), send, "remote");
  client.init(db, true);
  return { client, db, send, rows: (i = 0) => JSON.parse(send.mock.calls[i][0]).rows };
}
afterEach(() => {
  vi.useRealTimers();
});

it("collects nothing until consent and clears the queue on revocation", async () => {
  const { client, db, send } = fixture();
  client.action("content.add");
  expect(db.getAll().size).toBe(0);
  client.consent(true);
  client.action("ready.continue");
  client.consent(false);
  client.init(db, true);
  await vi.advanceTimersByTimeAsync(60000);
  expect(send).not.toHaveBeenCalled();
  expect(db.getAll().size).toBe(0);
});

it("retries a frozen batch across restart without folding later actions into it", async () => {
  const { client, db, send, rows } = fixture();
  client.consent(true);
  send.mockResolvedValueOnce(503);
  client.action("content.add");
  client.action("content.add");
  await client.flush();
  client.init(db, true);
  client.action("content.remove", "phone_link");
  await client.flush();
  await client.flush();
  expect(send.mock.calls[0][0]).toBe(send.mock.calls[1][0]);
  expect(rows()[0].count).toBe(2);
  expect(rows(2)[0].metric.input).toBe("phone_link");
});

it("caps at deadline, excludes background time and closes once", async () => {
  const { client, rows } = fixture();
  client.consent(true);
  client.start(15, 30, 0);
  client.foreground(false, 300000);
  client.foreground(true, 660000);
  client.finish(930000);
  client.finish(940000);
  await client.flush();
  expect(rows()).toHaveLength(2);
  expect(rows()[1]).toMatchObject({ seconds: 540, count: 1, metric: { outcome: "expired" } });
});

it("separates reset from interrupted windows and honors server shutdown", async () => {
  const { client, db, send, rows } = fixture();
  client.consent(true);
  client.start(5, 10, 1000);
  client.finish(6000, true);
  client.start(5, 10, 10000);
  client.init(db, true);
  send.mockResolvedValueOnce(410);
  await client.flush();
  expect(rows()[1].metric.outcome).toBe("ended_early");
  expect(rows()[2].metric.outcome).toBe("incomplete");
  expect(client.enabled).toBe(false);
  expect(db.getAll().size).toBe(0);
});

it("drops stale data, bounds batches and survives storage failures", async () => {
  const { client, db, rows } = fixture();
  client.consent(true);
  client.action("ready.continue");
  vi.setSystemTime(Date.now() + 8 * 86400000);
  for (let rest = 1; rest < 150; rest++)
    client.record({ kind: "timer_saved", stage: "edit", watch: 10, rest });
  await client.flush();
  expect(rows()).toHaveLength(100);
  expect(rows()[0].metric.kind).toBe("timer_saved");
  vi.spyOn(db, "set").mockImplementation(() => {
    throw Error();
  });
  expect(() => client.action("content.add")).not.toThrow();
  expect(client.enabled).toBe(false);
});

it("aborts an in-flight upload and ignores its response after re-enabling", async () => {
  const { client, send, rows } = fixture();
  let resolve!: (status: number) => void;
  send.mockImplementationOnce(() => new Promise<number>((done) => { resolve = done; }));
  client.consent(true);
  client.action("player.next");
  const first = client.flush();
  client.consent(false);
  expect(send.mock.calls[0][1].aborted).toBe(true);
  client.consent(true);
  client.action("player.previous");
  resolve(410);
  await first;
  await client.flush();
  expect(rows(1)[0].metric.action).toBe("player.previous");
});

it("clears consent and queued data on startup in a disabled build", () => {
  const { client, db } = fixture();
  client.consent(true);
  client.action("setup.save");
  client.init(db, false);
  client.init(db, true);
  expect(client.enabled).toBe(false);
  expect(db.getAll().size).toBe(0);
});

it("requires fresh consent and sends only closed action labels for channel choices", async () => {
  const { client, db, rows, send } = fixture();
  db.set("analytics.v1", JSON.stringify({ pending: [] }));
  client.init(db, true);
  expect(client.enabled).toBe(false);
  expect(db.get("analytics.v1")).toBeNull();
  client.selectChannel("HiSU1iisbHA");
  client.consent(true);
  client.selectChannel("HiSU1iisbHA");
  client.selectChannel("private-link", "phone_link");
  await client.flush();
  expect(rows()).toMatchObject([
    { count: 1, metric: { action: "player.select_little_bear", input: "remote" } },
    { count: 1, metric: { action: "player.tune", input: "phone_link" } },
  ]);
  expect(send.mock.calls[0][0]).not.toMatch(/HiSU1iisbHA|private-link/);
});
