import {bearer, endpoint, HttpError, sameSecret} from "./http.ts";
import {approvedChannels, CatalogError, discoverCatalog, type CatalogLists} from "./youtubeCatalog.ts";

export type CatalogRefreshDeps = {
  secret: () => string;
  channels: () => string;
  apiKey: () => string;
  claim: () => Promise<string | null>;
  publish: (claim: string, lists: CatalogLists) => Promise<boolean>;
  discover?: typeof discoverCatalog;
  log?: (message: string, details: unknown) => void;
};

export function catalogRefreshHandler(deps: CatalogRefreshDeps) {
  return endpoint(async request => {
    if (!sameSecret(bearer(request), deps.secret())) throw new HttpError(401, "Authentication required.");
    // Validate configuration before reserving quota. No implicit channels or Android key fallback.
    let channels: string[];
    try { channels = approvedChannels(deps.channels()); }
    catch { throw new HttpError(503, "Approved channels are not configured."); }
    const apiKey = deps.apiKey();
    if (!apiKey.trim()) throw new HttpError(503, "Service configuration is incomplete.");
    const claim = await deps.claim();
    if (!claim) return {status: "not_due"};
    try {
      const {lists, requests} = await (deps.discover ?? discoverCatalog)({apiKey, channels});
      if (!await deps.publish(claim, lists)) throw new CatalogError("refresh_lease_expired");
      const counts = {popular: lists.popular.length, new: lists.new.length, requests};
      deps.log?.("YouTube catalog refreshed", counts);
      return {status: "refreshed", ...counts};
    } catch (error) {
      // The claim already enforces four-hour backoff; do not clear the previous snapshot.
      deps.log?.("YouTube catalog refresh failed", error instanceof CatalogError ? error.code : "database_error");
      throw new HttpError(503, "Catalog refresh unavailable; previous snapshot retained.");
    }
  });
}
