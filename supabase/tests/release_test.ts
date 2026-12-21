import {sameSecret, HttpError} from "../functions/_shared/http.ts";
import {liveVersionCode, readProductionTrack} from "../functions/_shared/release.ts";

function assert(condition: boolean) { if (!condition) throw Error("Assertion failed"); }

Deno.test("only fully rolled-out production releases reach TVs", () => {
  assert(liveVersionCode({releases: [
    {status: "completed", versionCodes: ["31"]},
    {status: "inProgress", versionCodes: ["32"]},
    {status: "halted", versionCodes: ["33"]},
    {status: "draft", versionCodes: ["34"]},
  ]}) === 31);
  assert(liveVersionCode({releases: [{status: "completed", versionCodes: ["29", "30", "x", "", "-4", "2100000001"]}]}) === 30);
});

Deno.test("no version is offered before a release completes", () => {
  assert(liveVersionCode({}) === null);
  assert(liveVersionCode({releases: [{status: "inProgress", versionCodes: ["32"]}, {status: "completed"}]}) === null);
});

Deno.test("only the exact scheduler secret is accepted", () => {
  assert(sameSecret("s3cret", "s3cret"));
  for (const given of ["", "s3cre", "s3cret!", "S3cret"]) assert(!sameSecret(given, "s3cret"));
  assert(!sameSecret("", ""));
});

Deno.test("the track is read in an edit that is always discarded", async () => {
  const app = "https://play.test/app";
  const original = globalThis.fetch;
  const calls: string[] = [];
  const serve = (trackStatus: number) => {
    calls.length = 0;
    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      calls.push((init?.method ?? "GET") + " " + url.slice(app.length));
      if (url === app + "/edits") return Promise.resolve(Response.json({id: "edit 1"}));
      if (url.endsWith("/tracks/production")) {
        return Promise.resolve(trackStatus === 200
          ? Response.json({releases: [{status: "completed", versionCodes: ["31"]}]})
          : new Response("{}", {status: trackStatus}));
      }
      return Promise.resolve(new Response(null, {status: 204}));
    }) as typeof fetch;
  };
  const expected = "POST /edits|GET /edits/edit%201/tracks/production|DELETE /edits/edit%201";
  try {
    serve(200);
    assert(liveVersionCode(await readProductionTrack(app, "token")) === 31);
    assert(calls.join("|") === expected);

    serve(403);
    const refused = await readProductionTrack(app, "token").then(() => null, error => error);
    assert(refused instanceof HttpError && refused.status === 502);
    assert(calls.join("|") === expected);
  } finally {
    globalThis.fetch = original;
  }
});
