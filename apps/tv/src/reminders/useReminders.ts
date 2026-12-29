import { useCallback, useEffect, useRef } from "react";
import { AppState, PermissionsAndroid, Platform } from "react-native";
import { NativeModule, requireOptionalNativeModule } from "expo-modules-core";
import { analytics } from "../analytics";

declare class LocalReminders extends NativeModule<{ onReminderOpened: () => void }> {
  state(): { available: boolean; allowed: boolean; asked: boolean };
  markAsked(): void;
  visit(active: boolean): void;
  takeOpened(): boolean;
}

const native = Platform.OS === "android" && !Platform.isTV
  ? requireOptionalNativeModule<LocalReminders>("LocalReminders")
  : null;

/**
 * Reminders have no controls of their own: Android's notification permission decides.
 * Each visit reschedules them when notifications are allowed and cancels them otherwise.
 * Old native builds and televisions do nothing.
 */
export function useReminders(eligible: boolean): void {
  const asking = useRef(false);

  const drainOpen = useCallback(() => {
    // The native token is consumed once locally. The existing collector sends only opted-in counts.
    try {
      if (native?.takeOpened()) analytics.action("reminders.opened");
    } catch { /* opening the normal app must work without reminders */ }
  }, []);

  useEffect(() => {
    if (!native || !eligible) return;
    const module = native;
    // Android 13+ needs permission. Ask once; afterwards Android settings is the only switch.
    const ask = async () => {
      if (asking.current || Number(Platform.Version) < 33) return;
      const { available, allowed, asked } = module.state();
      if (!available || allowed || asked) return;
      asking.current = true;
      try {
        const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
        module.markAsked();
        module.visit(AppState.currentState === "active");
        if (answer === PermissionsAndroid.RESULTS.GRANTED) analytics.action("reminders.on");
      } finally {
        asking.current = false;
      }
    };
    const visit = (next: string) => {
      if (next !== "active" && next !== "background") return;
      try {
        if (next === "active") drainOpen();
        module.visit(next === "active");
        if (next === "active") void ask().catch(() => { /* reminders are optional */ });
      } catch { /* the timer must work without reminders */ }
    };
    visit(AppState.currentState === "background" ? "background" : "active");
    const appSub = AppState.addEventListener("change", visit);
    const openSub = module.addListener("onReminderOpened", drainOpen);
    return () => { appSub.remove(); openSub.remove(); };
  }, [eligible, drainOpen]);
}
