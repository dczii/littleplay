import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";

const html = readFileSync(
  new URL(
    "../../modules/youtube-player/android/src/main/assets/youtube_player.html",
    import.meta.url,
  ),
  "utf8",
);
const script = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;

/** Run the real player page against a fake IFrame API that records calls. */
function openPage(tv: boolean) {
  const calls: string[] = [];
  let events: {
    onReady: () => void;
    onStateChange: (e: { data: number }) => void;
  } | null = null;
  class Player {
    playVideo?: () => void;
    pauseVideo?: () => void;
    loadVideoById?: (v: { videoId: string }) => void;
    cueVideoById?: (v: { videoId: string }) => void;
    constructor(_el: string, options: { videoId: string; events: NonNullable<typeof events> }) {
      calls.push(`create ${options.videoId}`);
      events = options.events;
    }
  }
  let player: Player | null = null;
  const page: Record<string, any> = {
    location: { origin: "https://app" },
    YT: {
      Player: class extends Player {
        constructor(el: string, options: any) {
          super(el, options);
          player = this;
        }
      },
    },
  };
  page.window = page;
  runInNewContext(script, page);
  page.attachSession(1, tv);
  page.onYouTubeIframeAPIReady();
  return {
    page,
    calls,
    state: (data: number) => events!.onStateChange({ data }),
    // Like YouTube, the player only gains its methods once it is ready.
    ready: () => {
      player!.playVideo = () => calls.push("play");
      player!.pauseVideo = () => calls.push("pause");
      player!.loadVideoById = (v) => calls.push(`load ${v.videoId}`);
      player!.cueVideoById = (v) => calls.push(`cue ${v.videoId}`);
      events!.onReady();
    },
  };
}

describe("player page", () => {
  it("plays the first video and every later one on TV", () => {
    const tv = openPage(true);
    tv.page.loadVideo("a", 0);
    tv.ready();
    tv.page.loadVideo("b", 12);
    expect(tv.calls).toEqual(["create a", "play", "load b"]);
  });

  it("waits for play on touch devices, but obeys the phone remote", () => {
    const touch = openPage(false);
    touch.page.loadVideo("a", 0);
    touch.ready();
    touch.page.loadVideo("b", 0);
    expect(touch.calls).toEqual(["create a", "cue b"]);
    touch.page.play();
    touch.page.pause();
    expect(touch.calls.slice(2)).toEqual(["play", "pause"]);
  });

  it("loads the newest channel when it changes before the player is ready", () => {
    const tv = openPage(true);
    tv.page.loadVideo("a", 0);
    tv.page.loadVideo("b", 0);
    tv.page.loadVideo("c", 0);
    tv.ready();
    expect(tv.calls).toEqual(["create a", "load c"]);
  });

  it("does not restart a video that was requested twice", () => {
    const tv = openPage(true);
    tv.page.loadVideo("a", 0);
    tv.ready();
    tv.page.loadVideo("a", 0);
    expect(tv.calls).toEqual(["create a", "play"]);
    tv.state(0);
    tv.page.loadVideo("a", 0);
    expect(tv.calls.at(-1)).toBe("load a");
  });

  it("stays silent while the app is hidden and resumes on return", () => {
    const tv = openPage(true);
    tv.page.loadVideo("a", 0);
    tv.ready();
    tv.page.hostPause();
    tv.state(2);
    tv.page.play();
    expect(tv.calls).toEqual(["create a", "play", "pause"]);
    tv.page.hostResume();
    expect(tv.calls.at(-1)).toBe("play");

    tv.page.hostPause();
    tv.page.loadVideo("b", 0);
    expect(tv.calls.at(-1)).toBe("pause");
    tv.page.hostResume();
    expect(tv.calls.at(-1)).toBe("load b");
  });

  it("keeps a deliberate pause after leaving and returning", () => {
    const tv = openPage(true);
    tv.page.loadVideo("a", 0);
    tv.ready();
    tv.page.pause();
    tv.page.hostPause();
    tv.page.hostResume();
    expect(tv.calls).toEqual(["create a", "play", "pause", "pause"]);
  });
});
