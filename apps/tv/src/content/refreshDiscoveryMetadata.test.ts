import { expect, it, vi } from "vitest";
import { discoveryEntry } from "./discoveryCatalog";
import { refreshDiscoveryMetadata } from "./refreshDiscoveryMetadata";
import { ID, NOW, snapshot, repo } from "./discoveryFixtures.testdata";
vi.mock("android-identity", () => ({androidPackageName: () => "com.littleplay.tv", signingCertSha1Hex: () => "abc"}));
vi.mock("expo-constants", () => ({default: {expoConfig: {extra: {}}}}));

it("refreshes metadata from the shared feed without additional API calls", async () => {
  const db = repo(); db.upsert({...discoveryEntry(snapshot, ID, NOW)!, title: "Old title", lastProbedWallMs: NOW - 86400000});
  const lookup = vi.fn();
  expect(await refreshDiscoveryMetadata(db, snapshot, "key", {now: NOW, lookup})).toMatchObject([{id: ID, title: "Approved show"}]);
  expect(lookup).not.toHaveBeenCalled();
});
it("retains selected ID but clears expired metadata when lookup is unavailable", async () => {
  const db = repo(); db.upsert({...discoveryEntry(snapshot, ID, NOW)!, lastProbedWallMs: NOW - 31 * 86400000});
  await refreshDiscoveryMetadata(db, null, "", {now: NOW});
  expect(db.list()).toMatchObject([{id: ID, source: "Discovery", title: `Video ${ID}`, thumbnailUrl: null}]);
});
it("never re-adds a discovery removed over the phone during metadata lookup", async () => {
  const db = repo(); db.upsert({...discoveryEntry(snapshot, ID, NOW)!, lastProbedWallMs: NOW - 2 * 86400000});
  const lookup = vi.fn(async () => {db.remove(ID); return [];});
  expect(await refreshDiscoveryMetadata(db, null, "key", {now: NOW, lookup})).toEqual([]);
  expect(db.list()).toEqual([]);
});
