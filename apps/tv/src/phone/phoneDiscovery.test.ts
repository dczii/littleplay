import { describe, expect, it, vi } from "vitest";
import { DISCOVERY_FRESH_MS, readCachedDiscovery } from "../content/discoveryCatalog";
import { NOW, config, repo, snapshot } from "../content/discoveryFixtures.testdata";
import { loadPhoneDiscovery } from "./phoneDiscovery";

describe("catalog for the phone page", () => {
  it("shares one request between phones and asks again after it settles", async () => {
    const db = repo();
    const fetchImpl = vi.fn(async () => Response.json([snapshot]));
    const options = { now: () => NOW, fetchImpl };
    const results = await Promise.all([
      loadPhoneDiscovery(db, config, options),
      loadPhoneDiscovery(db, config, options),
    ]);
    expect(results).toEqual([{ snapshot, status: "ready" }, { snapshot, status: "ready" }]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    await loadPhoneDiscovery(db, config, { ...options, now: () => NOW + 2 * 60 * 60 * 1000 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("answers from the saved catalog when the network is slow, then keeps the late result", async () => {
    const db = repo();
    let finish = (_: Response) => {};
    const fetchImpl = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve; }));
    const options = { now: () => NOW, fetchImpl, waitMs: 5 };
    expect(await loadPhoneDiscovery(db, config, options)).toEqual({ snapshot: null, status: "unavailable" });
    const joined = loadPhoneDiscovery(db, config, { ...options, waitMs: 1000 });
    finish(Response.json([snapshot]));
    expect(await joined).toEqual({ snapshot, status: "ready" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(readCachedDiscovery(db, NOW)).toEqual(snapshot);

    const later = { ...options, now: () => NOW + DISCOVERY_FRESH_MS };
    expect(await loadPhoneDiscovery(db, config, later)).toEqual({ snapshot, status: "stale" });
  });
});
