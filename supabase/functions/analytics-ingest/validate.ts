type Dict = Record<string, unknown>;
const object = (v: unknown): v is Dict => !!v && typeof v === "object" && !Array.isArray(v);
const exact = (v: Dict, keys: string) =>
  Object.keys(v).sort().join(" ") === keys && Object.keys(v).every((k) => !k.includes(" "));
const integer = (v: unknown, max: number, min = 1): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const actions = [
  "setup.increase",
  "setup.decrease",
  "setup.save",
  "settings.increase",
  "settings.decrease",
  "settings.save",
  "content.add",
  "content.remove",
  "ready.continue",
  "reminders.on",
  "reminders.off",
  "reminders.opened",
  "player.tune",
  "player.select_little_bear",
  "player.select_daniel_tiger",
  "player.select_thomas_and_friends",
  "player.select_kids_field_trips",
  "player.select_caities_classroom",
  "player.next",
  "player.previous",
  "player.exit",
];

function validRow(row: unknown, now: number) {
  if (
    !object(row) ||
    !exact(row, "count day metric seconds") ||
    !integer(row.count, 10000) ||
    typeof row.day !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(row.day)
  )
    return false;
  const date = Date.parse(row.day);
  if (
    !Number.isFinite(date) ||
    new Date(date).toISOString().slice(0, 10) !== row.day ||
    date > now ||
    date <= now - 7 * 86400000
  )
    return false;
  const m = row.metric;
  if (!object(m) || (m.kind !== "window_summary" && row.seconds !== 0)) return false;
  const pair = integer(m.watch, 60) && integer(m.rest, 180);
  switch (m.kind) {
    case "timer_saved":
      return exact(m, "kind rest stage watch") && pair && (m.stage === "setup" || m.stage === "edit");
    case "action":
      return (
        exact(m, "action input kind") &&
        actions.includes(m.action as string) &&
        ["remote", "touch", "phone_link", "unknown"].includes(m.input as string)
      );
    case "content_added":
      return (
        exact(m, "collection kind source") &&
        (m.source === "manual"
          ? m.collection === "other"
          : m.source === "built_in" && (m.collection === "stories" || m.collection === "field_trips"))
      );
    case "window_started":
      return exact(m, "kind rest watch") && pair;
    case "window_summary":
      return (
        exact(m, "kind outcome watch") &&
        integer(m.watch, 60) &&
        ["expired", "ended_early", "incomplete"].includes(m.outcome as string) &&
        integer(row.seconds, m.outcome === "incomplete" ? 0 : m.watch * 60 * row.count, 0)
      );
    default:
      return false;
  }
}

export function validBatch(v: unknown, now: number): v is { id: string; rows: Dict[]; version: 1 } {
  return (
    object(v) &&
    exact(v, "id rows version") &&
    v.version === 1 &&
    typeof v.id === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v.id) &&
    Array.isArray(v.rows) &&
    v.rows.length > 0 &&
    v.rows.length <= 100 &&
    v.rows.every((r) => validRow(r, now))
  );
}
