import { describe, expect, it } from "vitest";
import type { AllowlistEntry } from "@littleplay/core";
import { discoveryEntry } from "./discoveryCatalog";
import { hasSelectionChanges, rebaseSelection, saveSelectionDraft, selectionFrom } from "./selectionDraft";
import { filterPresetEntries, presetEntry } from "../subscriptions/catalog";
import { PRESET_PLAYLISTS } from "./presetPlaylists";
import { restoreShows } from "../subscriptions/backup";
import { NOW, ID, ID2, snapshot, repo } from "./discoveryFixtures.testdata";

const manual = (id: string): AllowlistEntry => ({id, kind: "Video", title: id, source: "ManualUrl", thumbnailUrl: null,
  embeddable: null, addedAtWallMs: NOW - 1000, lastProbedWallMs: null});
const verified = (id: string) => discoveryEntry(snapshot, id, NOW)!;

describe("parent selection draft", () => {
  it("stores a single validated catalog selection even if it appears in both tabs", () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    const initial = selectionFrom([], false), draft = new Map(initial);
    draft.set(ID, verified(ID)); draft.set(ID, {...verified(ID), title: "Forged title"});
    expect(hasSelectionChanges(initial, draft)).toBe(true);
    const saved = saveSelectionDraft(db, initial, draft, false, NOW);
    expect(saved).toMatchObject({entries: [{id: ID, source: "Discovery", title: "Approved show"}]});
    expect(filterPresetEntries(db.list())).toHaveLength(1);
  });
  it("preserves old discovery picks when rankings refresh and tier changes", () => {
    const db = repo(); db.upsert(verified(ID)); db.upsert(manual("manual12345"));
    db.setCatalog("discovery", JSON.stringify({...snapshot, popular: [], new: []}), NOW);
    const enrolled = selectionFrom(db.list(), true);
    expect([...enrolled.keys()]).toEqual([ID]);
    const draft = new Map(enrolled); const preset = presetEntry(PRESET_PLAYLISTS[0], NOW); draft.set(preset.id, preset);
    expect(saveSelectionDraft(db, enrolled, draft, true, NOW)).toHaveProperty("entries");
    expect(db.list().map(entry => entry.id)).toContain("manual12345");
    expect(filterPresetEntries(db.list()).map(entry => entry.id)).toContain(ID);
  });
  it("rejects forged or expired discovery IDs and manual entries in catalog-only mode", () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    const initial = selectionFrom([], true);
    expect(saveSelectionDraft(db, initial, new Map([["unknown1234", {...verified(ID), id: "unknown1234"}]]), true, NOW)).toHaveProperty("error");
    expect(saveSelectionDraft(db, initial, new Map([[ID, manual(ID)]]), true, NOW)).toHaveProperty("error");
    expect(saveSelectionDraft(db, initial, new Map([[ID, verified(ID)]]), true, NOW + 8 * 86400000)).toHaveProperty("error");
    expect(db.list()).toEqual([]);
  });
  it("merges explicit edits without deleting concurrent remote additions or re-adding remote removals", () => {
    const db = repo(); db.upsert(manual(ID)); db.upsert(verified(ID2));
    const initial = selectionFrom(db.list(), false), draft = new Map(initial);
    draft.delete(ID);
    db.remove(ID2); // remote deleted an unchanged draft entry
    db.upsert(manual("remote12345"));
    expect(saveSelectionDraft(db, initial, draft, false, NOW)).toMatchObject({entries: [{id: "remote12345"}]});
  });
  it("shows phone edits in an open picker and keeps unsaved edits", () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    db.upsert(manual("keep1234567")); db.upsert(manual("drop1234567")); db.upsert(manual("gone1234567"));
    const initial = selectionFrom(db.list(), false), draft = new Map(initial);
    draft.delete("drop1234567"); draft.set(ID, verified(ID));
    db.remove("gone1234567"); db.upsert(manual("remote12345"));
    const next = rebaseSelection({initial, draft}, db.list(), false);
    expect([...next.draft.keys()].sort()).toEqual([ID, "keep1234567", "remote12345"].sort());
    expect(hasSelectionChanges(next.initial, next.draft)).toBe(true);
    const direct = repo(); direct.setCatalog("discovery", JSON.stringify(snapshot), NOW); direct.replaceAll(db.list());
    const ids = (result: ReturnType<typeof saveSelectionDraft>) => "entries" in result && result.entries.map(entry => entry.id).sort();
    expect(ids(saveSelectionDraft(db, next.initial, next.draft, false, NOW)))
      .toEqual(ids(saveSelectionDraft(direct, initial, draft, false, NOW)));
  });
  it("has nothing left to save when the phone already made the same edit", () => {
    const db = repo();
    const initial = selectionFrom(db.list(), false), draft = new Map(initial).set(ID, verified(ID));
    db.upsert(verified(ID));
    const next = rebaseSelection({initial, draft}, db.list(), false);
    expect(hasSelectionChanges(next.initial, next.draft)).toBe(false);
  });
  it("retains hidden legacy entries and only trusts known discoveries from backup", () => {
    const unverified = {...verified(ID), id: "unknown1234"};
    const backups = [verified(ID), unverified];
    const restored = restoreShows(backups, [], NOW, snapshot);
    expect(restored.map(entry => entry.source)).toEqual(["Discovery", "ManualUrl"]);
    expect(filterPresetEntries(restored).map(entry => entry.id)).toEqual([ID]);
    expect(restoreShows([verified(ID)], [verified(ID)], NOW, null)[0].source).toBe("Discovery");
  });
});
