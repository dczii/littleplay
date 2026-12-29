import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, PermissionsAndroid, Platform } from "react-native";
import { NativeModule, requireOptionalNativeModule } from "expo-modules-core";
import { analytics } from "../analytics";
import { shouldInvite, unavailableReminders, type ReminderState } from "./model";

declare class LocalReminders extends NativeModule<{ onReminderOpened: () => void }> {
  state(): ReminderState;
  prepare(): void;
  dismiss(): void;
  setEnabled(enabled: boolean, active: boolean): boolean;
  visit(active: boolean): void;
  takeOpened(): boolean;
}

const native = Platform.OS === "android" && !Platform.isTV
  ? requireOptionalNativeModule<LocalReminders>("LocalReminders")
  : null;

export type ReminderControls = ReminderState & {
  showInvite: boolean;
  busy: boolean;
  error: string | null;
  enable: () => void;
  disable: () => void;
  dismiss: () => void;
  openSettings: () => void;
};

/** Optional native module: old development builds and televisions simply hide this feature. */
export function useReminders(eligible: boolean, cycleCompleted: boolean): ReminderControls {
  const [state, setState] = useState(unavailableReminders);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const refresh = useCallback(() => {
    if (native) setState(native.state());
  }, []);

  const drainOpen = useCallback(() => {
    // The native token is consumed once locally. The existing collector sends only opted-in counts.
    try {
      if (native?.takeOpened()) analytics.action("reminders.opened");
    } catch { /* opening the normal app must work without reminders */ }
  }, []);

  useEffect(() => {
    if (!native || !eligible) return;
    const visit = (next: string) => {
      if (next !== "active" && next !== "background") return;
      try {
        if (next === "active") drainOpen();
        native.visit(next === "active");
      } catch {
        setError("Reminders could not be scheduled. You can try again in Parent settings.");
      } finally {
        try { refresh(); } catch { /* optional module or storage may be unavailable */ }
      }
    };
    visit(AppState.currentState === "background" ? "background" : "active");
    const appSub = AppState.addEventListener("change", visit);
    const openSub = native.addListener("onReminderOpened", drainOpen);
    return () => { appSub.remove(); openSub.remove(); };
  }, [eligible, drainOpen, refresh]);

  const enable = useCallback(() => {
    if (!native || !eligible || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    void (async () => {
      try {
        const previouslyEnabled = native.state().enabled;
        // Create the quiet channel, then ask only after an explicit parent action.
        native.prepare();
        if (Number(Platform.Version) >= 33) {
          const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
          const alreadyAllowed = await PermissionsAndroid.check(permission);
          if (!alreadyAllowed) await PermissionsAndroid.request(permission);
        }
        if (!native.state().allowed) {
          setError("Notifications are off in Android settings.");
          return;
        }
        if (!native.setEnabled(true, AppState.currentState === "active")) {
          setError("Could not turn on reminders. Please try again.");
          return;
        }
        if (!previouslyEnabled) analytics.action("reminders.on");
      } catch {
        setError("Could not turn on reminders. Please try again.");
      } finally {
        try { refresh(); } catch { /* keep the last known state */ }
        inFlight.current = false;
        setBusy(false);
      }
    })();
  }, [eligible, refresh]);

  const disable = useCallback(() => {
    if (!native || inFlight.current) return;
    setError(null);
    try {
      const wasEnabled = native.state().enabled;
      if (!native.setEnabled(false, AppState.currentState === "active")) {
        setError("Could not turn off reminders. Please try again.");
      } else if (wasEnabled) analytics.action("reminders.off");
      refresh();
    } catch {
      setError("Could not update reminders. Please try again.");
      try { refresh(); } catch { /* keep the last known state */ }
    }
  }, [refresh]);

  const dismiss = useCallback(() => {
    if (!native || inFlight.current) return;
    try { native.dismiss(); refresh(); }
    catch { setError("Could not save your choice. Please try again."); }
  }, [refresh]);

  const openSettings = useCallback(() => {
    void Linking.openSettings().catch(() => setError("Could not open Android settings."));
  }, []);

  const visible = eligible ? state : unavailableReminders;
  return { ...visible, showInvite: shouldInvite(visible, cycleCompleted), busy, error,
    enable, disable, dismiss, openSettings };
}
