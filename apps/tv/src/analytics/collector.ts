import { PRESET_PLAYLISTS, type PresetItem } from "../content/presetPlaylists";
import type { SqliteKv } from "../data/sqliteKv";

type Input = "remote" | "touch" | "phone_link" | "unknown";
export type Action =
  | "setup.increase"
  | "setup.decrease"
  | "setup.save"
  | "settings.increase"
  | "settings.decrease"
  | "settings.save"
  | "content.add"
  | "content.remove"
  | "ready.continue"
  | "reminders.on"
  | "reminders.off"
  | "reminders.opened"
  | PresetItem["selection"]
  | "player.tune"
  | "player.next"
  | "player.previous"
  | "player.exit";
export type Metric =
  | { kind: "action"; action: Action; input: Input }
  | {
      kind: "content_added";
      source: "built_in" | "manual";
      collection: "stories" | "field_trips" | "other";
    }
  | { kind: "timer_saved"; stage: "setup" | "edit"; watch: number; rest: number }
  | { kind: "window_started"; watch: number; rest: number }
  | { kind: "window_summary"; watch: number; outcome: "expired" | "ended_early" | "incomplete" };
type Row = { day: string; metric: Metric; count: number; seconds: number };
type Batch = { version: 1; id: string; rows: Row[] };
type State = { pending: Row[]; sending?: Batch; open?: number };
type Transport = (body: string, signal: AbortSignal) => Promise<number>;
const key = "analytics.v2";
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const oldest = () => day(Date.now() - 6 * 86400000);

export class Collector {
  private state?: State;
  private kv?: SqliteKv;
  private window?: { until: number; since?: number; elapsed: number };
  private request?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  private failures = 0;

  constructor(
    private uuid: () => string,
    private send: Transport,
    private input: Input,
  ) {}

  get enabled() {
    return !!this.state;
  }

  init(kv: SqliteKv, available: boolean) {
    this.stop();
    this.kv = kv;
    try {
      // Never reuse consent or queued counts from the earlier pilot.
      if (kv.get("analytics.v1")) kv.delete("analytics.v1");
      const saved = kv.get(key);
      if (!available) {
        if (saved) kv.delete(key);
        return;
      }
      if (!saved) return;
      const state: State = JSON.parse(saved);
      if (!Array.isArray(state.pending)) return;
      this.state = state;
      if (state.open) {
        const watch = state.open;
        delete state.open;
        this.record({ kind: "window_summary", watch, outcome: "incomplete" });
      }
      this.schedule();
    } catch {
      this.stop();
    }
  }

  private stop() {
    this.state = undefined;
    this.window = undefined;
    this.request?.abort();
    this.request = undefined;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.failures = 0;
  }

  consent(allow: boolean) {
    if (!this.kv) return false;
    this.stop();
    try {
      if (allow) {
        const state = { pending: [] };
        this.kv.set(key, JSON.stringify(state));
        this.state = state;
      } else this.kv.delete(key);
      return true;
    } catch {
      return false;
    }
  }

  // Count a deliberate app control press once. Never send a supplied ID or player data.
  selectChannel(entryId: string, input = this.input) {
    if (!this.enabled) return;
    const preset = PRESET_PLAYLISTS.find((item) => item.id === entryId);
    this.action(preset?.selection ?? "player.tune", input);
  }

  action(action: Action, input = this.input) {
    this.record({ kind: "action", action, input });
  }

  record(metric: Metric, seconds = 0) {
    const state = this.state;
    if (!state) return;
    const today = day(Date.now());
    const row = state.pending.find(
      (r) => r.day === today && r.count < 10000 && JSON.stringify(r.metric) === JSON.stringify(metric),
    );
    if (row) {
      row.count++;
      row.seconds += seconds;
    } else state.pending.push({ day: today, metric, count: 1, seconds });
    this.persist();
    this.schedule();
  }

  start(watch: number, rest: number, now: number) {
    if (!this.state) return;
    this.state.open = watch;
    this.window = { until: now + watch * 60000, since: now, elapsed: 0 };
    this.record({ kind: "window_started", watch, rest });
  }

  foreground(active: boolean, now: number) {
    const w = this.window;
    if (w && !active && w.since !== undefined) {
      w.elapsed += Math.max(0, Math.min(now, w.until) - w.since);
      w.since = undefined;
    } else if (w && active && w.since === undefined) w.since = now;
    if (active) this.schedule();
  }

  finish(now: number, reset = false) {
    const watch = this.state?.open;
    if (!watch || !this.window || !this.state) return;
    this.foreground(false, now);
    const seconds = Math.min(watch * 60, Math.floor(this.window.elapsed / 1000));
    this.window = undefined;
    delete this.state.open;
    this.record({ kind: "window_summary", watch, outcome: reset ? "ended_early" : "expired" }, seconds);
  }

  private persist() {
    const state = this.state;
    if (!state) return;
    const cutoff = oldest();
    state.pending = state.pending.filter((r) => r.day >= cutoff);
    // Only ASCII enums, numbers, dates and UUIDs. Reserve space for a frozen batch.
    if (state.pending.length > 1100) state.pending = state.pending.slice(-1100);
    try {
      let value = JSON.stringify(state);
      while (value.length > 256 * 1024 && state.pending.length) {
        state.pending.splice(0, 100);
        value = JSON.stringify(state);
      }
      this.kv?.set(key, value);
    } catch {
      this.stop();
    }
  }

  private schedule() {
    if (!this.state || this.timer || this.request || (!this.state.pending.length && !this.state.sending))
      return;
    const delay = Math.min(3600000, 30000 * 2 ** this.failures);
    this.timer = setTimeout(
      () => {
        void this.flush();
      },
      delay + Math.random() * 5000,
    );
  }

  async flush() {
    const state = this.state;
    if (!state || this.request) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    const request = (this.request = new AbortController());
    const timeout = setTimeout(() => request.abort(), 15000);
    try {
      if (state.sending?.rows.some((r) => r.day < oldest())) delete state.sending;
      this.persist();
      if (!state.sending && state.pending.length) {
        state.sending = { version: 1, id: this.uuid(), rows: state.pending.splice(0, 100) };
        this.persist();
      }
      if (!state.sending || state !== this.state) return;
      const status = await this.send(JSON.stringify(state.sending), request.signal);
      if (state !== this.state) return;
      if (status === 410) {
        this.consent(false);
        return;
      }
      if (status >= 500 || status === 429 || status === 408) throw Error();
      delete state.sending;
      this.failures = 0;
      this.persist();
    } catch {
      if (state === this.state) this.failures++;
    } finally {
      clearTimeout(timeout);
      if (request === this.request) {
        this.request = undefined;
        this.schedule();
      }
    }
  }
}
