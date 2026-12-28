import type { AllowlistRepository } from "../data/allowlistRepo";
import {
  loadDiscoveryCatalog,
  readCachedDiscovery,
  type DiscoveryConfig,
  type DiscoveryResult,
} from "../content/discoveryCatalog";

/** The TV's HTTP server gives a phone request 8 seconds. Answer before that. */
export const PHONE_DISCOVERY_WAIT_MS = 5_000;

const inFlight = new WeakMap<AllowlistRepository, Promise<DiscoveryResult>>();

/** Load the shared catalog for the phone page. Phones asking at the same time
 * share one request. A slow network returns the saved catalog now, and the
 * request still finishes and fills the cache for the next try. */
export async function loadPhoneDiscovery(
  repo: AllowlistRepository,
  config: DiscoveryConfig,
  options: { now?: () => number; fetchImpl?: typeof fetch; waitMs?: number } = {},
): Promise<DiscoveryResult> {
  let request = inFlight.get(repo);
  if (!request) {
    request = loadDiscoveryCatalog(repo, config, options).finally(() => inFlight.delete(repo));
    inFlight.set(repo, request);
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<DiscoveryResult>((resolve) => {
    timer = setTimeout(() => {
      const snapshot = readCachedDiscovery(repo, (options.now ?? Date.now)());
      resolve({ snapshot, status: snapshot ? "stale" : "unavailable" });
    }, options.waitMs ?? PHONE_DISCOVERY_WAIT_MS);
  });
  try {
    return await Promise.race([request, late]);
  } finally {
    clearTimeout(timer);
  }
}
