import { expect, it, vi } from "vitest";
import { checkUpdate, type UpdateDeps } from "./checkUpdate";

const fail = async () => { throw new Error("unavailable"); };
const check = (deps: Partial<UpdateDeps>) =>
  checkUpdate({ isTv: false, installed: 27, askPlay: async () => false, latest: async () => 28, ...deps });

it("trusts Google Play on phones", async () => {
  const latest = vi.fn(async () => 28);
  expect(await check({ askPlay: async () => true, latest })).toBe("play");
  expect(await check({ latest })).toBeNull();
  expect(latest).not.toHaveBeenCalled();
});

it("compares the published version on TVs and when Play cannot answer", async () => {
  const askPlay = vi.fn(fail);
  expect(await check({ isTv: true, askPlay })).toBe("listing");
  expect(askPlay).not.toHaveBeenCalled();
  expect(await check({ askPlay: fail })).toBe("listing");
});

it("stays quiet when current, newer, unknown or offline", async () => {
  for (const latest of [async () => 27, async () => 26, async () => null, fail]) {
    expect(await check({ isTv: true, latest })).toBeNull();
  }
  expect(await check({ isTv: true, installed: null })).toBeNull();
});
