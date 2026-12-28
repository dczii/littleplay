import {approvedChannels, CatalogError, discoverCatalog, type CatalogLists} from "../functions/_shared/youtubeCatalog.ts";
import {catalogRefreshHandler, type CatalogRefreshDeps} from "../functions/_shared/catalogRefresh.ts";

const CHANNEL = "UC" + "a".repeat(22), OTHER = "UC" + "b".repeat(22);
const UPLOADS = "UU" + "a".repeat(22);
const NOW = Date.parse("2026-12-28T00:00:00Z");
const id = (n: number) => String(n).padStart(11, "0");
function equal(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
function video(n: number, views = String(n), changes: Record<string, unknown> = {}) {
  return {id: id(n), snippet: {channelId: CHANNEL, channelTitle: "Approved channel", title: `Video ${n}`,
    publishedAt: new Date(NOW - (50 - n) * 86400000).toISOString(), liveBroadcastContent: "none",
    thumbnails: {high: {url: `https://i.ytimg.com/vi/${id(n)}/hqdefault.jpg`}}},
    status: {privacyStatus: "public", madeForKids: true, embeddable: true}, contentDetails: {},
    statistics: {viewCount: views}, ...changes};
}
function fake(rows: unknown[], top: number[], latest: number[], fail?: string) {
  const urls: URL[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input)); urls.push(url);
    equal(url.searchParams.has("key"), false);
    equal(new Headers(init?.headers).get("x-goog-api-key"), "test-key");
    const resource = url.pathname.split("/").at(-1);
    if (resource === fail) return new Response("private upstream error", {status: 403});
    if (resource === "channels") return Response.json({items: [{id: CHANNEL, contentDetails: {relatedPlaylists: {uploads: UPLOADS}}}]});
    if (resource === "search") {
      equal(url.searchParams.get("channelId"), CHANNEL);
      equal(url.searchParams.get("order"), "viewCount");
      equal(url.searchParams.get("safeSearch"), "strict");
      equal(url.searchParams.get("type"), "video");
      equal(url.searchParams.get("videoEmbeddable"), "true");
      return Response.json({items: top.map(n => ({id: {videoId: id(n)}}))});
    }
    if (resource === "playlistItems") {
      equal(url.searchParams.get("playlistId"), UPLOADS);
      return Response.json({items: latest.map(n => ({contentDetails: {videoId: id(n)}}))});
    }
    const requested = url.searchParams.get("id")!.split(",");
    if (requested.length > 50) throw Error("Oversized batch");
    return Response.json({items: rows.filter(row => requested.includes((row as {id: string}).id))});
  };
  return {fetchImpl, urls};
}

Deno.test("channel allowlist is explicit, bounded and deduplicated", () => {
  equal(approvedChannels(`${CHANNEL}, ${CHANNEL},${OTHER}`), [CHANNEL, OTHER]);
  for (const invalid of ["", "@anything", `${CHANNEL},`, Array.from({length: 9}, (_, n) => "UC"+String(n).repeat(22)).join(",")]) {
    try { approvedChannels(invalid); throw Error("accepted invalid allowlist"); }
    catch (error) { equal(error instanceof CatalogError, true); }
  }
});

Deno.test("popular and new are separately ranked, deduplicated and limited to 10", async () => {
  const numbers = Array.from({length: 15}, (_, i) => i + 1);
  const fixture = fake(numbers.map(n => video(n, String(1000 - n))), [...numbers, 1], [...numbers, 15]);
  const {lists, requests} = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL], now: NOW, ...fixture});
  equal(lists.popular.map(v => v.id), numbers.slice(0, 10).map(id));
  equal(lists.new.map(v => v.id), [...numbers].reverse().slice(0, 10).map(id));
  equal(requests, 4);
  equal("views" in lists.popular[0], false);
  equal(lists.popular[0].madeForKids, true);
});

Deno.test("unknown, unsafe, restricted, live and unapproved videos are excluded", async () => {
  const rows = [video(1), video(2, "99", {status: {privacyStatus: "private", madeForKids: true, embeddable: true}}),
    video(3, "99", {status: {privacyStatus: "public", madeForKids: false, embeddable: true}}),
    video(4, "99", {status: {privacyStatus: "public", embeddable: true}}),
    video(5, "99", {status: {privacyStatus: "public", madeForKids: true, embeddable: false}}),
    video(6, "99", {contentDetails: {contentRating: {ytRating: "ytAgeRestricted"}}}),
    video(7, "99", {contentDetails: {regionRestriction: {allowed: []}}}),
    video(8, "99", {snippet: {...video(8).snippet, channelId: OTHER}}),
    video(9, "99", {snippet: {...video(9).snippet, liveBroadcastContent: "live"}}),
    video(10, "99", {snippet: {...video(10).snippet, liveBroadcastContent: "upcoming"}}),
    video(11, "99", {snippet: {...video(11).snippet, publishedAt: "2099-01-01T00:00:00Z"}}),
    video(12, "not-known"), video(13, "99", {liveStreamingDetails: {actualEndTime: "2026-01-01"}}),
    video(14, "42", {contentDetails: {regionRestriction: {blocked: ["US"]}}}),
    video(15, "99", {contentDetails: null})];
  const numbers = Array.from({length: 16}, (_, i) => i + 1); // 16 is absent (deleted or private)
  const fixture = fake(rows, numbers, numbers);
  const {lists} = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL], now: NOW, ...fixture});
  equal(lists.popular.map(v => v.id), [id(14), id(1)]);
  equal(lists.new.map(v => v.id), [id(14), id(12), id(1)]);
});

Deno.test("metadata requests are batched and never exceed candidate limit", async () => {
  const top = Array.from({length: 50}, (_, i) => i + 1);
  const latest = Array.from({length: 50}, (_, i) => i + 51);
  const fixture = fake([...top, ...latest].map(n => video(n)), top, latest);
  const {requests} = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL], now: NOW, ...fixture});
  equal(requests, 5);
  equal(fixture.urls.filter(u => u.pathname.endsWith("/videos")).length, 2);
});

Deno.test("any upstream error aborts discovery without leaking response or key", async () => {
  for (const resource of ["channels", "search", "playlistItems", "videos"]) {
    const fixture = fake([video(1)], [1], [1], resource);
    const error = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL], now: NOW, ...fixture}).then(() => null, e => e);
    equal(error instanceof CatalogError, true);
    equal(error.message, "youtube_http_403");
  }
});

Deno.test("missing approved channels and malformed responses fail the whole refresh", async () => {
  const unavailable = fake([video(1)], [1], [1]);
  const missing = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL, OTHER], now: NOW, ...unavailable}).then(() => null, e => e);
  equal(missing.message, "channel_unavailable");
  equal(unavailable.urls.length, 1);
  const malformed: typeof fetch = async () => Response.json({error: "not a list"});
  const error = await discoverCatalog({apiKey: "test-key", channels: [CHANNEL], fetchImpl: malformed}).then(() => null, e => e);
  equal(error.message, "youtube_invalid_response");
});

Deno.test("scheduler authorization, no-op, publish and fail-closed behavior", async () => {
  let claims = 0, publishes = 0, discoveries = 0, due = false;
  let fail = false, publishSuccess = true;
  const lists: CatalogLists = {popular: [], new: []};
  const deps: CatalogRefreshDeps = {
    secret: () => "scheduler-secret", channels: () => CHANNEL, apiKey: () => "test-key",
    claim: async () => { claims++; return due ? "claim" : null; },
    discover: async () => { discoveries++; if (fail) throw new CatalogError("youtube_http_403"); return {lists, requests: 4}; },
    publish: async (claim, snapshot) => { publishes++; equal(claim, "claim"); equal(snapshot, lists); return publishSuccess; },
  };
  const handler = catalogRefreshHandler(deps);
  const call = (token: string, method = "POST") => handler(new Request("https://example.test/refresh", {method, headers: {Authorization: `Bearer ${token}`}}));
  equal((await call("wrong")).status, 401);
  equal((await call("scheduler-secret", "GET")).status, 405);
  equal(claims, 0);
  equal(await (await call("scheduler-secret")).json(), {status: "not_due"});
  equal(discoveries, 0);
  due = true;
  equal(await (await call("scheduler-secret")).json(), {status: "refreshed", popular: 0, new: 0, requests: 4});
  equal(publishes, 1);
  fail = true;
  equal((await call("scheduler-secret")).status, 503);
  equal(publishes, 1);
  fail = false; publishSuccess = false;
  equal((await call("scheduler-secret")).status, 503);
  equal(publishes, 2);
});
