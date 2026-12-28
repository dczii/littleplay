import { describe, expect, it } from "vitest";
import type { AllowlistEntry } from "@littleplay/core";
import { discoveryEntry } from "./discoveryCatalog";
import { hasSelectionChanges, saveSelectionDraft, selectionFrom } from "./selectionDraft";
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
  it("retains hidden legacy entries and only trusts known discoveries from backup", () => {
    const unverified = {...verified(ID), id: "unknown1234"};
    const backups = [verified(ID), unverified];
    const restored = restoreShows(backups, [], NOW, snapshot);
    expect(restored.map(entry => entry.source)).toEqual(["Discovery", "ManualUrl"]);
    expect(filterPresetEntries(restored).map(entry => entry.id)).toEqual([ID]);
    expect(restoreShows([verified(ID)], [verified(ID)], NOW, null)[0].source).toBe("Discovery");
  });
});
