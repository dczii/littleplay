import { validBatch } from "../functions/analytics-ingest/validate.ts";
const day = "2026-12-17";
const now = Date.parse(day);
const row = {
  day,
  count: 1,
  seconds: 0,
  metric: { kind: "timer_saved", stage: "setup", watch: 15, rest: 30 },
};
const batch = { version: 1, id: crypto.randomUUID(), rows: [row] };

Deno.test("limits the public contract to approved dimensions", () => {
  const metrics = [
    row.metric,
    { kind: "action", action: "player.select_little_bear", input: "phone_link" },
    { kind: "action", action: "ready.continue", input: "touch" },
    { kind: "window_started", watch: 1, rest: 180 },
    { kind: "window_summary", outcome: "expired", watch: 1 },
    { kind: "content_added", source: "built_in", collection: "stories" },
  ];
  for (const metric of metrics) {
    if (!validBatch({ ...batch, rows: [{ ...row, metric }] }, now))
      throw Error("valid counter rejected");
  }
  for (const bad of [
    { ...batch, account: "x" },
    { ...batch, rows: [] },
    { ...batch, rows: Array(101).fill(row) },
    ...[
      { day: "2026-12-18" },
      { day: "2026-12-10" },
      { count: 0 },
      { metric: { kind: "action", action: "player.select_arbitrary", input: "remote" } },
      { count: 1.2 },
      { seconds: 4 },
      { metric: { ...row.metric, videoId: "x" } },
      { metric: { ...row.metric, rest: 181 } },
      { metric: { kind: "action", action: "pin.1", input: "remote" } },
      { metric: { kind: "window_summary", outcome: "expired", watch: 1 }, seconds: 61 },
    ].map((extra) => ({ ...batch, rows: [{ ...row, ...extra }] })),
  ]) {
    if (validBatch(bad, now)) throw Error("invalid batch accepted");
  }
});
