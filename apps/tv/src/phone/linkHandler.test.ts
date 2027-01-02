import { describe, expect, it, vi } from "vitest";
import { validatePolicy } from "@littleplay/core";
import { AllowlistRepository, migrateAllowlistTables } from "../data/allowlistRepo";
import { createAllowlistMemorySql } from "../data/memoryAllowlistSql";
import { PRESET_PLAYLISTS } from "../content/presetPlaylists";
import * as fixtures from "../content/discoveryFixtures.testdata";
import {
  findShowCards,
  handleLinkRequest,
  handlePhoneRequest,
  phoneChannelId,
  type PhoneActions,
  type PhoneSnapshot,
} from "./linkHandler";

function repo(): AllowlistRepository {
  const sql = createAllowlistMemorySql();
  migrateAllowlistTables(sql);
  return new AllowlistRepository(sql);
}

const now = 1_700_000_000_000;

describe("findShowCards", () => {
  const card = (id: string) => ({
    id, kind: "Video" as const, title: id, thumbnailUrl: null, url: "", detail: null,
  });
  const catalog = (search: () => Promise<{ cards: ReturnType<typeof card>[]; nextPageToken: string | null }>) => ({
    video: async () => null,
    playlist: async () => null,
    channelUploads: async () => null,
    search,
    library: async () => ({ connected: false, cards: [] }),
  });

  it("returns typed search cards with the next page token for touch devices", async () => {
    const found = await findShowCards("little bear", null, {
      catalog: catalog(async () => ({ cards: [card("a"), card("b")], nextPageToken: "next" })),
    });
    expect(found).toEqual({ status: 200, payload: { cards: [card("a"), card("b")], nextPageToken: "next" } });
  });

  it("explains an empty first page and a missing catalog", async () => {
    const empty = await findShowCards("zzz", null, {
      catalog: catalog(async () => ({ cards: [], nextPageToken: null })),
    });
    expect(empty.payload.error).toBe("No shows found.");
    expect((await findShowCards("little bear", null, {})).status).toBe(503);
  });
});

describe("handleLinkRequest", () => {
  it("looks up a shared playlist link before anything is saved", async () => {
    const allowlist = repo();
    const found = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "find",
        body: JSON.stringify({
          text: "Little Bear\nhttps://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLtest123",
        }),
        entryId: "",
      },
      {
        now,
        catalog: {
          video: async () => ({
            title: "One episode",
            thumbnailUrl: null,
            detail: null,
          }),
          playlist: async () => ({
            title: "The show",
            thumbnailUrl: null,
            detail: null,
          }),
          channelUploads: async () => null,
          search: async () => [],
          library: async () => ({ connected: false, cards: [] }),
        },
      },
    );
    expect(found.status).toBe(200);
    expect(JSON.parse(found.body).cards.map((card: { kind: string; title: string }) => [card.kind, card.title])).toEqual([
      ["Playlist", "The show"],
      ["Video", "One episode"],
    ]);
    expect(allowlist.list()).toHaveLength(0);
  });


  it("adds a watch URL and lists the canonical link", async () => {
    const allowlist = repo();
    const added = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        }),
        entryId: "",
      },
      {
        now,
        lookup: async () => ({
          title: "Sample",
          thumbnailUrl: "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
        }),
      },
    );
    expect(added.status).toBe(201);
    expect(added.changed).toBe(true);
    expect(JSON.parse(added.body).link).toEqual({
      id: "dQw4w9WgXcQ",
      kind: "Video",
      title: "Sample",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
    expect(allowlist.list()[0]?.source).toBe("ManualUrl");

    const listed = await handleLinkRequest(
      allowlist,
      { method: "GET", route: "list", body: "", entryId: "" },
      { now },
    );
    expect(JSON.parse(listed.body).links).toHaveLength(1);
  });

  it("adds a playlist and a youtu.be link", async () => {
    const allowlist = repo();
    const playlist = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({
          url: "https://www.youtube.com/playlist?list=PLtest123",
        }),
        entryId: "",
      },
      { now },
    );
    expect(JSON.parse(playlist.body).link.url).toBe(
      "https://www.youtube.com/playlist?list=PLtest123",
    );

    const shortLink = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" }),
        entryId: "",
      },
      { now, lookup: async () => null },
    );
    expect(JSON.parse(shortLink.body).link).toMatchObject({
      id: "dQw4w9WgXcQ",
      kind: "Video",
      title: "dQw4w9WgXcQ",
    });
  });

  it("rejects a bad URL, a channel, and a duplicate", async () => {
    const allowlist = repo();
    const bad = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({ url: "not a url" }),
        entryId: "",
      },
      { now },
    );
    expect(bad.status).toBe(400);
    expect(JSON.parse(bad.body).error).toMatch(/YouTube link/);

    const channel = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({ url: "https://www.youtube.com/@kids" }),
        entryId: "",
      },
      { now },
    );
    expect(channel.status).toBe(400);
    expect(JSON.parse(channel.body).error).toMatch(/video and playlist/);

    await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" }),
        entryId: "",
      },
      { now },
    );
    const again = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        }),
        entryId: "",
      },
      { now },
    );
    expect(again.status).toBe(409);
    expect(again.changed).toBe(false);
    expect(allowlist.list()).toHaveLength(1);
  });

  it("keeps the row when title lookup fails", async () => {
    const allowlist = repo();
    const added = await handleLinkRequest(
      allowlist,
      {
        method: "POST",
        route: "add",
        body: JSON.stringify({ url: "https://youtu.be/dQw4w9WgXcQ" }),
        entryId: "",
      },
      {
        now,
        lookup: async () => {
          throw new Error("offline");
        },
      },
    );
    expect(added.status).toBe(201);
    expect(allowlist.list()[0]?.title).toBe("dQw4w9WgXcQ");
  });

  it("removes a link and reports a missing one", async () => {
    const allowlist = repo();
    allowlist.upsert({
      id: "PLcatalog",
      kind: "Playlist",
      title: "Little Bear",
      thumbnailUrl: null,
      embeddable: null,
      source: "Catalog",
      addedAtWallMs: now,
      lastProbedWallMs: null,
    });
    const listed = await handleLinkRequest(
      allowlist,
      { method: "GET", route: "list", body: "", entryId: "" },
      { now },
    );
    expect(JSON.parse(listed.body).links[0].url).toBe(
      "https://www.youtube.com/playlist?list=PLcatalog",
    );

    const removed = await handleLinkRequest(
      allowlist,
      { method: "DELETE", route: "remove", body: "", entryId: "PLcatalog" },
      { now },
    );
    expect(removed.status).toBe(200);
    expect(removed.changed).toBe(true);
    expect(allowlist.list()).toEqual([]);

    const missing = await handleLinkRequest(
      allowlist,
      { method: "DELETE", route: "remove", body: "", entryId: "PLcatalog" },
      { now },
    );
    expect(missing.status).toBe(404);
  });
});

function seed(allowlist: AllowlistRepository, id: string, title: string) {
  allowlist.upsert({
    id,
    kind: "Video",
    title,
    thumbnailUrl: null,
    embeddable: null,
    source: "ManualUrl",
    addedAtWallMs: now,
    lastProbedWallMs: null,
  });
}

function policyError(watchMin: number, restMin: number): string | null {
  const bad = validatePolicy({
    watchDurationMs: watchMin * 60_000,
    restDurationMs: restMin * 60_000,
  });
  return bad ? `Invalid ${bad.field}` : null;
}

function actions(snapshot: PhoneSnapshot, extra: Partial<PhoneActions> = {}): PhoneActions {
  return {
    snapshot: () => snapshot,
    tune: async () => {},
    setPlaying: async () => true,
    saveCursor: () => {},
    changePolicy: policyError,
    ...extra,
  };
}

describe("phone remote", () => {
  it("returns the link list with the current channel and timers", async () => {
    const allowlist = repo();
    seed(allowlist, "dQw4w9WgXcQ", "Sample");
    const listed = await handlePhoneRequest(
      allowlist,
      { method: "GET", route: "remote", body: "", entryId: "" },
      { now },
      actions({
        phase: "Playing",
        watchMin: 15,
        restMin: 30,
        remainingMs: 120_000,
        currentId: "dQw4w9WgXcQ",
        playing: null,
      }),
    );
    expect(listed.status).toBe(200);
    expect(JSON.parse(listed.body)).toEqual({
      links: [
        {
          id: "dQw4w9WgXcQ",
          kind: "Video",
          title: "Sample",
          url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        },
      ],
      currentId: "dQw4w9WgXcQ",
      playing: null,
      phase: "Playing",
      watchMin: 15,
      restMin: 30,
      remainingMs: 120_000,
    });
  });

  it("rejects a channel id that is not in the list", async () => {
    const allowlist = repo();
    seed(allowlist, "dQw4w9WgXcQ", "Sample");
    const tune = vi.fn(async () => {});
    const saveCursor = vi.fn();
    const rejected = await handlePhoneRequest(
      allowlist,
      {
        method: "PUT",
        route: "now",
        body: JSON.stringify({ id: "missing" }),
        entryId: "",
      },
      { now },
      actions(
        {
          phase: "Playing",
          watchMin: 15,
          restMin: 30,
          remainingMs: 0,
          currentId: "dQw4w9WgXcQ",
          playing: null,
        },
        { tune, saveCursor },
      ),
    );
    expect(rejected.status).toBe(404);
    expect(tune).not.toHaveBeenCalled();
    expect(saveCursor).not.toHaveBeenCalled();
  });

  it("tunes while a show is on and saves the cursor otherwise", async () => {
    const allowlist = repo();
    seed(allowlist, "dQw4w9WgXcQ", "Sample");
    const tune = vi.fn(async () => {});
    const saveCursor = vi.fn();
    const playing = {
      phase: "Playing" as const,
      watchMin: 15,
      restMin: 30,
      remainingMs: 0,
      currentId: null,
      playing: null,
    };
    const tuned = await handlePhoneRequest(
      allowlist,
      {
        method: "PUT",
        route: "now",
        body: JSON.stringify({ id: "dQw4w9WgXcQ" }),
        entryId: "",
      },
      { now },
      actions(playing, { tune, saveCursor }),
    );
    expect(tuned.status).toBe(200);
    expect(JSON.parse(tuned.body)).toEqual({ id: "dQw4w9WgXcQ" });
    expect(tune).toHaveBeenCalledWith("dQw4w9WgXcQ");
    expect(saveCursor).not.toHaveBeenCalled();

    const resting = await handlePhoneRequest(
      allowlist,
      {
        method: "PUT",
        route: "now",
        body: JSON.stringify({ id: "dQw4w9WgXcQ" }),
        entryId: "",
      },
      { now },
      actions({ ...playing, phase: "Resting" }, { tune, saveCursor }),
    );
    expect(resting.status).toBe(200);
    expect(saveCursor).toHaveBeenCalledWith("dQw4w9WgXcQ");
    expect(tune).toHaveBeenCalledTimes(1);
  });

  it("plays and pauses the video on the TV", async () => {
    const snapshot = {
      phase: "Playing" as const, watchMin: 15, restMin: 30, remainingMs: 0,
      currentId: "dQw4w9WgXcQ", playing: true,
    };
    const send = (method: string, route: string, body: string, setPlaying: PhoneActions["setPlaying"]) =>
      handlePhoneRequest(
        repo(), { method, route, body, entryId: "" }, { now }, actions(snapshot, { setPlaying }),
      );
    const setPlaying = vi.fn(async () => true);

    const paused = await send("PUT", "playback", '{"playing":false}', setPlaying);
    expect(paused.status).toBe(200);
    expect(setPlaying).toHaveBeenCalledWith(false);
    await send("PUT", "playback", '{"playing":true}', setPlaying);
    expect(setPlaying).toHaveBeenLastCalledWith(true);

    expect((await send("PUT", "playback", '{"playing":"yes"}', setPlaying)).status).toBe(400);
    expect(setPlaying).toHaveBeenCalledTimes(2);
    expect((await send("PUT", "playback", '{"playing":true}', async () => false)).status).toBe(409);

    const current = await send("GET", "now", "", setPlaying);
    expect(JSON.parse(current.body)).toEqual({ id: "dQw4w9WgXcQ", playing: true });
  });

  it("returns the timer bounds error and accepts an in-range policy", async () => {
    const allowlist = repo();
    const request = (watchMin: number, restMin: number) =>
      handlePhoneRequest(
        allowlist,
        {
          method: "PUT",
          route: "timer",
          body: JSON.stringify({ watchMin, restMin }),
          entryId: "",
        },
        { now },
        actions({
          phase: "AwaitingConfirmation",
          watchMin: 15,
          restMin: 30,
          remainingMs: 0,
          currentId: null,
          playing: null,
        }),
      );

    const watch = await request(0, 30);
    expect(watch.status).toBe(400);
    expect(JSON.parse(watch.body).error).toBe("Invalid watchDurationMs");

    const rest = await request(15, 181);
    expect(rest.status).toBe(400);
    expect(JSON.parse(rest.body).error).toBe("Invalid restDurationMs");

    const ok = await request(20, 45);
    expect(ok.status).toBe(200);
    expect(JSON.parse(ok.body)).toEqual({ watchMin: 20, restMin: 45 });
  });

  it("uses the live channel while playing and the cursor otherwise", () => {
    expect(phoneChannelId("Playing", "live", "cursor")).toBe("live");
    expect(phoneChannelId("Resting", "live", "cursor")).toBe("cursor");
    expect(phoneChannelId("AwaitingConfirmation", "live", null)).toBe("live");
    expect(phoneChannelId("Setup", null, null)).toBeNull();
  });
});

describe("enrolled phone catalog", () => {
  const preset = PRESET_PLAYLISTS[0]!;
  const deps = { now, catalogOnly: () => true };
  const request = (method: string, route: string, payload: unknown = {}, entryId = "") =>
    ({ method, route, body: JSON.stringify(payload), entryId });
  const snapshot: PhoneSnapshot = {
    phase: "Playing", watchMin: 15, restMin: 30, remainingMs: 3000, currentId: "custom", playing: null,
  };

  it("adds genuine built-in shows idempotently and ignores client-supplied metadata", async () => {
    const db = repo();
    const list = await handleLinkRequest(db, request("GET", "presets"), deps);
    expect(JSON.parse(list.body).cards.map((card: {id: string}) => card.id)).toContain(preset.id);
    const put = request("PUT", "presets", { id: preset.id, kind: "Video", title: "Fake", url: "https://other.com" });
    const first = await handleLinkRequest(db, put, deps);
    const second = await handleLinkRequest(db, put, deps);
    expect(first.changed).toBe(true);
    expect(second.changed).toBe(false);
    expect(db.list()).toHaveLength(1);
    expect(db.list()[0]).toMatchObject({ id: preset.id, kind: preset.kind, title: preset.title, source: "Catalog" });
    expect((await handleLinkRequest(db, request("PUT", "presets", { id: "custom" }), deps)).status).toBe(400);
  });

  it("filters legacy rows by catalog ID and kind and preserves hidden selections", async () => {
    const db = repo();
    seed(db, "custom", "Hidden");
    const realVideo = PRESET_PLAYLISTS.find(p => p.kind === "Video")!;
    seed(db, realVideo.id, "Saved before enrollment");
    const tune = vi.fn(async () => {});
    const remote = actions(snapshot, { tune });
    const getRemote = await handlePhoneRequest(db, request("GET", "remote"), deps, remote);
    expect(JSON.parse(getRemote.body)).toMatchObject({
      currentId: null, catalogOnly: true, links: [{ id: realVideo.id, title: "Saved before enrollment" }],
    });
    expect(JSON.parse((await handlePhoneRequest(db, request("GET", "now"), deps, remote)).body).id).toBeNull();
    expect((await handlePhoneRequest(db, request("PUT", "now", {id: "custom"}), deps, remote)).status).toBe(404);
    expect((await handleLinkRequest(db, request("DELETE", "remove", {}, "custom"), deps)).status).toBe(404);
    expect(tune).not.toHaveBeenCalled();
    expect((await handlePhoneRequest(db, request("PUT", "now", {id: realVideo.id}), deps, remote)).status).toBe(200);
    expect(tune).toHaveBeenCalledWith(realVideo.id);
    expect((await handleLinkRequest(db, request("DELETE", "remove", {}, realVideo.id), deps)).status).toBe(200);
    expect(db.list()).toHaveLength(1);
  });

  it("does not call discovery, library or URL lookups in catalog mode", async () => {
    const db = repo();
    const lookup = vi.fn();
    const catalog = { video: lookup, playlist: lookup, channelUploads: lookup, search: lookup, library: lookup };
    for (const attempt of [
      request("POST", "add", { url: preset.url }),
      request("POST", "find", { text: "little bear" }),
      request("POST", "find", { text: preset.url }),
      request("GET", "library"),
    ]) {
      expect((await handleLinkRequest(db, attempt, { ...deps, catalog, lookup })).status).toBe(403);
    }
    expect(lookup).not.toHaveBeenCalled();
    expect(db.list()).toHaveLength(0);
  });

  it("does not persist a URL lookup that completed after enrollment", async () => {
    const db = repo();
    let enrolled = false;
    const response = await handleLinkRequest(db, request("POST", "add", { url: preset.url }), {
      now, catalogOnly: () => enrolled,
      lookup: async () => {
        enrolled = true;
        return { title: "From a stale page", thumbnailUrl: null };
      },
    });
    expect(response.status).toBe(403);
    expect(db.list()).toHaveLength(0);
  });
});

describe("shared catalog on the phone page", () => {
  const { ID, ID2, NOW, snapshot } = fixtures;
  const request = (method: string, payload: unknown = {}) =>
    ({ method, route: "presets", body: JSON.stringify(payload), entryId: "" });
  const cached = () => {
    const db = repo();
    db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    return db;
  };

  it.each([["legacy", undefined], ["enrolled", () => true]])(
    "gives %s families the same Popular and New lists plus the starter shows", async (_name, catalogOnly) => {
      const response = await handleLinkRequest(cached(), request("GET"), {
        now: NOW, catalogOnly, discovery: async () => ({ snapshot, status: "ready" }),
      });
      const body = JSON.parse(response.body);
      expect(body).toMatchObject({ version: snapshot.version, fetchedAt: snapshot.fetched_at, status: "ready" });
      expect(body.popular).toEqual([{
        id: ID, kind: "Video", title: "Approved show", detail: "Official channel",
        thumbnailUrl: `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`,
      }]);
      expect(body.new.map((card: { id: string }) => card.id)).toEqual([ID2, ID]);
      expect(body.cards.map((card: { id: string }) => card.id)).toEqual(PRESET_PLAYLISTS.map((preset) => preset.id));
    });

  it("still offers starter shows when the feed is unavailable", async () => {
    const response = await handleLinkRequest(repo(), request("GET"), {
      now: NOW, discovery: async () => ({ snapshot: null, status: "unavailable" }),
    });
    const body = JSON.parse(response.body);
    expect(body).toMatchObject({ version: null, status: "unavailable", popular: [], new: [] });
    expect(body.cards.length).toBeGreaterThan(0);
  });

  it("adds a catalog video once, using the TV's metadata", async () => {
    const db = cached();
    const added = vi.fn();
    const deps = { now: NOW, added };
    const put = request("PUT", {
      id: ID, version: snapshot.version, title: "Forged", kind: "Playlist", source: "Catalog", thumbnailUrl: "https://attacker.test/a",
    });
    expect((await handleLinkRequest(db, put, deps))).toMatchObject({ status: 201, changed: true });
    expect((await handleLinkRequest(db, put, deps))).toMatchObject({ status: 200, changed: false });
    expect(db.list()).toEqual([expect.objectContaining({
      id: ID, kind: "Video", title: "Approved show", source: "Discovery",
      thumbnailUrl: `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`,
    })]);
    expect(added).toHaveBeenCalledTimes(1);
    expect(added).toHaveBeenCalledWith("other", "built_in");
  });

  it("rejects IDs outside the TV's snapshot and asks an outdated page to refresh", async () => {
    const db = cached();
    const deps = { now: NOW, catalogOnly: () => true };
    const forged = await handleLinkRequest(db, request("PUT", { id: "unknown1234", version: snapshot.version }), deps);
    expect(forged.status).toBe(400);
    const outdated = await handleLinkRequest(db, request("PUT", { id: "unknown1234", version: "older" }), deps);
    expect(outdated.status).toBe(409);
    expect(JSON.parse(outdated.body).refresh).toBe(true);
    const expired = await handleLinkRequest(db, request("PUT", { id: ID, version: snapshot.version }),
      { ...deps, now: NOW + 8 * 86_400_000 });
    expect(expired.status).toBe(409);
    for (const body of ["null", "[]", "nope", "{}"]) {
      expect((await handleLinkRequest(db, { ...request("PUT"), body }, deps)).status).toBe(400);
    }
    expect(db.list()).toEqual([]);
  });

  it("keeps a pick listed and removable after it leaves the daily lists", async () => {
    const db = cached();
    const deps = { now: NOW, catalogOnly: () => true };
    await handleLinkRequest(db, request("PUT", { id: ID }), deps);
    db.setCatalog("discovery", JSON.stringify({ ...snapshot, popular: [], new: [] }), NOW);
    const list = await handleLinkRequest(db, { ...request("GET"), route: "list" }, deps);
    expect(JSON.parse(list.body).links.map((link: { id: string }) => link.id)).toEqual([ID]);
    expect((await handleLinkRequest(db, request("PUT", { id: ID }), deps)).status).toBe(200);
    const removed = await handleLinkRequest(db, { ...request("DELETE"), route: "remove", entryId: ID }, deps);
    expect(removed.status).toBe(200);
    expect(db.list()).toEqual([]);
  });

  it("lets an enrolled family pick a video that is hidden as a manual link", async () => {
    const db = cached();
    seed(db, ID, "Old manual link");
    expect((await handleLinkRequest(db, request("PUT", { id: ID }), { now: NOW, catalogOnly: () => true })).status).toBe(201);
    expect(db.list()).toMatchObject([{ id: ID, source: "Discovery" }]);
  });
});

describe("TV sign-in from the phone remote", () => {
  const start = vi.fn();
  const auth = { start, signedIn: false, pending: false, failed: false };
  const request = (method: string, signIn?: typeof auth & { userCode?: string }) =>
    handlePhoneRequest(repo(), { method, route: "signin", body: "", entryId: "" }, { now, signIn });

  it("can explain backup during setup without enabling sign-in", async () => {
    const deps = { now, phoneBackupEnabled: true };
    const remote = await handlePhoneRequest(
      repo(), { method: "GET", route: "remote", body: "", entryId: "" }, deps,
      actions({ phase: "Setup", watchMin: 15, restMin: 30, remainingMs: 0, currentId: null, playing: null }),
    );
    expect(JSON.parse(remote.body).phoneBackupEnabled).toBe(true);
    const start = await handlePhoneRequest(
      repo(), { method: "PUT", route: "signin", body: "", entryId: "" }, deps,
    );
    expect(start.status).toBe(404);
  });

  it("requires the TV settings binding and an explicit PUT", async () => {
    start.mockClear();
    expect((await request("PUT")).status).toBe(404);
    expect((await request("GET", auth)).status).toBe(200);
    expect((await request("POST", auth)).status).toBe(405);
    expect(start).not.toHaveBeenCalled();
    expect((await request("PUT", auth)).status).toBe(202);
    expect(start).toHaveBeenCalledOnce();
  });

  it("exposes only the pairing code and status and never restarts active pairing", async () => {
    start.mockClear();
    const pair = { ...auth, userCode: "TEST-CODE", handle: "private", idToken: "private" };
    expect(JSON.parse((await request("PUT", pair)).body)).toEqual({
      userCode: "TEST-CODE", pending: false, failed: false,
    });
    await request("PUT", { ...auth, pending: true });
    expect(JSON.parse((await request("PUT", { ...pair, signedIn: true })).body))
      .toEqual({ signedIn: true });
    expect(start).not.toHaveBeenCalled();
  });
});
