import { describe, expect, it, vi } from "vitest";
import { discoveryEntry, loadDiscoveryCatalog, parseDiscoverySnapshot, readCachedDiscovery, DISCOVERY_FRESH_MS } from "./discoveryCatalog";

import { NOW, ID, ID2, config, video, snapshot, repo } from "./discoveryFixtures.testdata";

describe("shared discovery snapshot", () => {
  it("parses both tabs with overlapping IDs but rejects duplicate IDs within a tab", () => {
    expect(parseDiscoverySnapshot(snapshot, NOW)).toEqual(snapshot);
    expect(parseDiscoverySnapshot({...snapshot, new: [video(ID), video(ID)]}, NOW)).toBeNull();
    expect(parseDiscoverySnapshot({...snapshot, popular: Array(11).fill(video(ID))}, NOW)).toBeNull();
  });
  it("requires verified kids and public embedding flags, approved channel ID shape and safe thumbnail", () => {
    for (const invalid of [{madeForKids: false}, {embeddable: null}, {channelId: "unknown"}, {id: "bad"}, {publishedAt: "2027-01-01"}]) {
      expect(parseDiscoverySnapshot({...snapshot, popular: [{...video(ID), ...invalid}]}, NOW)).toBeNull();
    }
    expect(parseDiscoverySnapshot({...snapshot, popular: [{...video(ID), thumbnailUrl: "https://attacker.test/a"}]}, NOW)?.popular[0].thumbnailUrl).toBeNull();
  });
  it("rejects expired and future snapshots; derives trusted selection from ID only", () => {
    expect(parseDiscoverySnapshot(snapshot, NOW + 7 * DISCOVERY_FRESH_MS)).toBeNull();
    expect(parseDiscoverySnapshot(snapshot, NOW - 2 * DISCOVERY_FRESH_MS)).toBeNull();
    expect(discoveryEntry(snapshot, "unknown1234", NOW)).toBeNull();
    expect(discoveryEntry(snapshot, ID2, NOW)).toMatchObject({id: ID2, title: "Approved show", source: "Discovery", kind: "Video"});
  });
  it("uses only publishable API key, shares one snapshot across both tabs and caches reads", async () => {
    const db = repo();
    const fetchImpl = vi.fn(async () => Response.json([snapshot]));
    const opts = {now: () => NOW, fetchImpl};
    expect(await loadDiscoveryCatalog(db, config, opts)).toEqual({snapshot, status: "ready"});
    expect(fetchImpl).toHaveBeenCalledWith(expect.stringContaining("/rest/v1/youtube_catalog?"), expect.objectContaining({headers: {apikey: config.key, Accept: "application/json"}}));
    expect(await loadDiscoveryCatalog(db, config, opts)).toEqual({snapshot, status: "ready"});
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await loadDiscoveryCatalog(db, config, {...opts, force: true});
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
  it("keeps an eligible old cache after an upstream failure and clears it after expiration", async () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    const fetchImpl = vi.fn(async () => { throw Error("offline"); });
    expect(await loadDiscoveryCatalog(db, config, {now: () => NOW + DISCOVERY_FRESH_MS, fetchImpl})).toEqual({snapshot, status: "stale"});
    expect(await loadDiscoveryCatalog(db, config, {now: () => NOW + 7 * DISCOVERY_FRESH_MS, fetchImpl})).toEqual({snapshot: null, status: "unavailable"});
    expect(db.getCatalog("discovery")).toBeNull();
  });
  it("clears cache on a successful empty response rather than continuing to offer revoked entries", async () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    const fetchImpl = vi.fn(async () => Response.json([]));
    expect(await loadDiscoveryCatalog(db, config, {now: () => NOW, fetchImpl, force: true})).toEqual({snapshot: null, status: "empty"});
    expect(readCachedDiscovery(db, NOW)).toBeNull();
  });
  it("drops the cached catalog without a request when the rollout switch is off", async () => {
    const db = repo(); db.setCatalog("discovery", JSON.stringify(snapshot), NOW);
    const fetchImpl = vi.fn(async () => Response.json([snapshot]));
    expect(await loadDiscoveryCatalog(db, {...config, enabled: false}, {now: () => NOW, fetchImpl, force: true}))
      .toEqual({snapshot: null, status: "unavailable"});
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(readCachedDiscovery(db, NOW)).toBeNull();
  });
  it("renders fallback without a configured project and doesn't make a request", async () => {
    const fetchImpl = vi.fn(async () => Response.json([snapshot]));
    expect(await loadDiscoveryCatalog(repo(), {url: "", key: ""}, {now: () => NOW, fetchImpl})).toEqual({snapshot: null, status: "unavailable"});
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
