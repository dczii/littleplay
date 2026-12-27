import { useCallback, useEffect, useState } from "react";
import { AppState } from "react-native";
import { createAudioPlaylist, setAudioModeAsync } from "expo-audio";
import type { TimerPhase } from "@littleplay/core";
import type { SqliteKv } from "../data/sqliteKv";
import { loadBreakMusic, saveBreakMusic, shouldPlayBreakMusic } from "./breakMusic";

// Original tracks made by tools/make-break-music.py.
const TRACKS = [
  require("../../assets/break-music/drifting-clouds.m4a"),
  require("../../assets/break-music/little-lantern.m4a"),
  require("../../assets/break-music/quiet-garden.m4a"),
];
const VOLUME = 0.6;

function startMusic(): () => void {
  const playlist = createAudioPlaylist({ sources: TRACKS, loop: "all" });
  let stopped = false;
  playlist.volume = VOLUME;
  // Wait for the mode, so the music pauses for calls and other apps' audio.
  void setAudioModeAsync({ interruptionMode: "doNotMix", shouldPlayInBackground: false })
    .catch(() => undefined)
    .then(() => {
      if (!stopped) playlist.play();
    });
  return () => {
    stopped = true;
    // Pausing first hands audio focus back before the YouTube player needs it.
    playlist.pause();
    playlist.destroy();
    playlist.release();
  };
}

export type BreakMusic = { on: boolean; toggle: () => void };

export function useBreakMusic(kv: SqliteKv | null, phase: TimerPhase | undefined): BreakMusic {
  const [on, setOn] = useState(() => kv != null && loadBreakMusic(kv));
  const [foreground, setForeground] = useState(AppState.currentState === "active");

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => setForeground(next === "active"));
    return () => sub.remove();
  }, []);

  const playing = shouldPlayBreakMusic({ enabled: on, foreground, phase });
  useEffect(() => {
    if (!playing) return;
    try {
      return startMusic();
    } catch {
      // The break works the same without music.
      return;
    }
  }, [playing]);

  const toggle = useCallback(() => {
    const next = !on;
    setOn(next);
    try {
      if (kv) saveBreakMusic(kv, next);
    } catch {
      // The choice still applies until the app closes.
    }
  }, [kv, on]);

  return { on, toggle };
}
