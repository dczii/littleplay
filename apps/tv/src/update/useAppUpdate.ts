import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { requireOptionalNativeModule } from "expo-modules-core";
import { readLatestVersionCode } from "../subscriptions/backend";
import { checkUpdate, type UpdateSource } from "./checkUpdate";

const LISTING = "https://play.google.com/store/apps/details?id=com.littleplay.tv";

type NativeUpdate = {
  isUpdateAvailable(): Promise<boolean>;
  startUpdate(): Promise<void>;
  openListing(): Promise<void>;
};
const native = requireOptionalNativeModule<NativeUpdate>("LittlePlayAppUpdate");

async function openListing() {
  try {
    if (!native) throw new Error("Google Play is unavailable.");
    await native.openListing();
  } catch {
    await Linking.openURL(LISTING);
  }
}

/** Offers a newer Play release at launch and each time the app comes back. */
export function useAppUpdate() {
  const [source, setSource] = useState<UpdateSource | null>(null);

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      const found = await checkUpdate({
        isTv: Platform.isTV,
        installed: Constants.expoConfig?.android?.versionCode ?? null,
        askPlay: async () => {
          if (!native) throw new Error("In-app updates are unavailable.");
          return native.isUpdateAvailable();
        },
        latest: readLatestVersionCode,
      });
      if (mounted) setSource(found);
    };
    void check();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      mounted = false;
      listener.remove();
    };
  }, []);

  // Hides it for now; the next check offers it again until the app is current.
  const dismiss = useCallback(() => setSource(null), []);

  const start = useCallback(async () => {
    if (source === "play" && native) await native.startUpdate();
    else await openListing();
  }, [source]);

  return { available: source !== null, start, dismiss };
}
