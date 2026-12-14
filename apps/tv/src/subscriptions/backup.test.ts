import { beforeEach, describe, expect, it } from "vitest";
import {
  parseShows, restoreShows, syncBackup, type BackupBase, type BackupChoice, type BackupSettings,
  type BackupShow, type RemoteBackup,
} from "./backup";

const show = (id: string): BackupShow => ({ id, kind: "Playlist", title: id, thumbnailUrl: null, source: "Catalog" });
const settings = (watch: number, ...ids: string[]): BackupSettings =>
  ({ times: { watch, rest: 30 }, shows: ids.map(show) });

let cloud: RemoteBackup | null;
let beforeWrite: (() => void) | undefined;

function device(local: BackupSettings | null) {
  let base: BackupBase = {};
  const self = {
    local,
    active: true,
    forget: () => { base = {}; },
    sync: (choice?: BackupChoice) => syncBackup({
      read: async () => cloud,
      write: async (next, revision) => {
        beforeWrite?.();
        beforeWrite = undefined;
        if ((cloud?.revision ?? null) !== revision) return false;
        cloud = next;
        return true;
      },
      local: () => self.local,
      base: () => base,
      saveBase: (next) => { base = next; },
      applyTimes: (times) => { self.local = { ...self.local!, times }; return null; },
      applyShows: (shows) => { self.local = { ...self.local!, shows }; },
      active: () => self.active,
    }, choice),
  };
  return self;
}

beforeEach(() => { cloud = null; beforeWrite = undefined; });

describe("settings backup", () => {
  it("creates the first backup from the device", async () => {
    expect(await device(settings(15, "a")).sync()).toEqual({});
    expect(cloud).toEqual({ ...settings(15, "a"), revision: 1 });
  });

  it("changes neither side on sign-in when both already have settings", async () => {
    cloud = { ...settings(20, "b"), revision: 4 };
    const tv = device(settings(15, "a"));
    expect(await tv.sync()).toEqual(settings(20, "b"));
    tv.local = settings(10, "a");
    await tv.sync();
    expect(cloud).toEqual({ ...settings(20, "b"), revision: 4 });
    expect(tv.local).toEqual(settings(10, "a"));
  });

  it("resolves each section separately", async () => {
    cloud = { ...settings(20, "b"), revision: 4 };
    const tv = device(settings(15, "a"));
    await tv.sync();
    expect(await tv.sync({ section: "times", keep: "account" })).toEqual({ shows: [show("b")] });
    expect(tv.local).toEqual(settings(20, "a"));
    expect(await tv.sync({ section: "shows", keep: "device" })).toEqual({});
    expect(cloud).toEqual({ ...settings(20, "a"), revision: 5 });
  });

  it("restores shows to a device with none and fills in a backup without them", async () => {
    cloud = { ...settings(15, "a", "b"), revision: 1 };
    const empty = device(settings(15));
    expect(await empty.sync()).toEqual({});
    expect(empty.local).toEqual(settings(15, "a", "b"));
    cloud = { times: { watch: 15, rest: 30 }, shows: null, revision: 1 };
    await device(settings(15, "c")).sync();
    expect(cloud?.shows).toEqual([show("c")]);
  });

  it("carries later edits between synced devices, including clearing the list", async () => {
    const one = device(settings(15, "a"));
    const two = device(settings(15, "a"));
    await one.sync();
    await two.sync();
    one.local = settings(25);
    await one.sync();
    expect(await two.sync()).toEqual({});
    expect(two.local).toEqual(settings(25));
  });

  it("asks when both devices changed the same setting while apart", async () => {
    const one = device(settings(15, "a"));
    const two = device(settings(15, "a"));
    await one.sync();
    await two.sync();
    one.local = settings(25, "a");
    two.local = settings(5, "a");
    await one.sync();
    expect(await two.sync()).toEqual({ times: { watch: 25, rest: 30 } });
    expect(two.local).toEqual(settings(5, "a"));
    expect(cloud?.times.watch).toBe(25);
  });

  it("re-reads when another device writes first", async () => {
    const tv = device(settings(15, "a"));
    await tv.sync();
    tv.local = settings(10, "a");
    beforeWrite = () => { cloud = { ...settings(40, "a"), revision: 2 }; };
    expect(await tv.sync()).toEqual({ times: { watch: 40, rest: 30 } });
    expect(cloud?.times.watch).toBe(40);
  });

  it("asks again after signing out and editing", async () => {
    const tv = device(settings(15, "a"));
    await tv.sync();
    tv.forget();
    tv.local = settings(10, "a");
    expect(await tv.sync()).toEqual({ times: { watch: 15, rest: 30 } });
  });

  it("does nothing during setup or after the account changed", async () => {
    expect(await device(null).sync()).toBeNull();
    const tv = device(settings(15));
    tv.active = false;
    expect(await tv.sync()).toBeNull();
    expect(cloud).toBeNull();
  });
});

it("drops malformed and repeated shows from the account", () => {
  expect(parseShows({})).toBeNull();
  expect(parseShows([null, { id: "../x", kind: "Video" }, { id: "a", kind: "Other" },
    { id: "a", kind: "Video", thumbnailUrl: "http://x", source: "?" }, { id: "a", kind: "Video" }])).toEqual([
    { id: "a", kind: "Video", title: "a", thumbnailUrl: null, source: "ManualUrl" },
  ]);
});

it("restores account order and keeps local playback checks", () => {
  const known = { ...show("a"), embeddable: false, addedAtWallMs: 5, lastProbedWallMs: 9 };
  const restored = restoreShows([show("b"), show("a")], [known], 100);
  expect(restored.map((entry) => [entry.id, entry.addedAtWallMs])).toEqual([["b", 98], ["a", 99]]);
  expect(restored[1]).toMatchObject({ embeddable: false, lastProbedWallMs: 9 });
});
