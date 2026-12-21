import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { validatePolicy } from "@littleplay/core";
import type { SessionApi } from "../app/session";
import { deviceTime } from "../time/deviceTime";
import { enrollmentKey, hasFreeTrial, hasRoutines, readLocal, routineKey, type WeeklyRoutine } from "./access";
import { useBackup } from "./useBackup";
import { phoneBackupEnabled, subscriptionConfig, subscriptionsEnabled } from "./config";
import { clearParentPin, hasParentPin, LOCAL_PARENT_PIN_OWNER, setParentPin, unlockParentPin } from "./pin";
import { useSubscription } from "./useSubscription";
import { SubscriptionPinScreen } from "../ui/screens/SubscriptionPinScreen";
import {
  BackupScreen, AccountScreen, ParentSignInScreen, PlansScreen, TrialScreen, WeeklyRoutineScreen,
} from "../ui/screens/SubscriptionScreens";

type Route = "intro" | "sign-in" | "recover" | "pin" | "trial" | "account" | "plans" | "routines";
type UnlockDestination = "setup" | "settings" | "account" | "content";

export function useParentFlow(session: SessionApi) {
  const { kv, snapshot, subscriptionAccess, closeSettings } = session;
  const subscription = useSubscription(kv);
  const [route, setRoute] = useState<Route | null>(null);
  const [destination, setDestination] = useState<UnlockDestination>("setup");
  const ticket = useRef(0);
  const owner = subscriptionsEnabled ? kv?.get(enrollmentKey) : null;
  const account = subscription.accountId;
  const backup = useBackup(subscriptionsEnabled ? null : account, kv, session, session.showSettings);
  const parentId = account ?? (owner === "deleted" ? null : owner);
  const fresh = snapshot?.phase === "Setup";
  const catalogOnly = Boolean(owner);
  const now = deviceTime();
  const catalogAvailable = !catalogOnly || hasFreeTrial(subscription.check, now);
  const premium = subscriptionsEnabled && hasRoutines(subscription.check, now);
  const undecided = Boolean(account && kv && !kv.get("subscriptions.trial_choice." + account));
  const offeredTrial = undecided && subscription.check &&
    !subscription.check.access.trialEndsAt && !subscription.check.access.paidUntil;

  useEffect(() => {
    subscriptionAccess(account, subscription.check);
  }, [subscriptionAccess, account, subscription.check]);

  const { cancelSignIn } = subscription;
  const [phoneState, setPhoneState] = useState<"idle" | "starting" | "failed">("idle");
  const { bindPhoneSignIn, showSettings } = session;
  useEffect(() => {
    if (!phoneBackupEnabled || !showSettings || subscription.startupError) return;
    bindPhoneSignIn({
      signedIn: Boolean(account),
      userCode: subscription.pair?.userCode,
      pending: phoneState === "starting",
      failed: phoneState === "failed",
      start: () => {
        bindPhoneSignIn(null);
        const current = ++ticket.current;
        setPhoneState("starting");
        setRoute("account");
        const fail = () => {
          if (current === ticket.current) setPhoneState("failed");
        };
        void subscription.signIn(fail, () => setPhoneState("idle")).then(() => {
          if (current === ticket.current) setPhoneState("idle");
        }, fail);
      },
    });
    return () => bindPhoneSignIn(null);
  }, [account, bindPhoneSignIn, phoneState, showSettings, subscription]);
  useEffect(() => {
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "background") return;
      ++ticket.current;
      setRoute((current) => current === "sign-in" || current === "recover" || current === "plans" ? current : null);
      closeSettings();
    });
    return () => listener.remove();
  }, [closeSettings]);

  let screenRoute = route;
  if (subscriptionsEnabled && !subscription.loading && kv && fresh && !screenRoute) {
    if (!account) screenRoute = "sign-in";
    else if (!hasParentPin(kv, account)) screenRoute = "pin";
    else if (offeredTrial) screenRoute = "trial";
  }

  function back() {
    setPhoneState("idle");
    ++ticket.current;
    if (screenRoute === "plans") {
      setRoute("account");
    } else if (screenRoute === "recover") {
      cancelSignIn();
      setRoute("pin");
    } else {
      cancelSignIn();
      setRoute(null);
    }
  }

  function openSettings() {
    setDestination("settings");
    setRoute("pin");
  }

  /** Manage playlists, behind the same parent PIN as Parent settings. */
  function openManageContent() {
    setDestination("content");
    setRoute("pin");
  }

  function openAccount() {
    if (!subscriptionsEnabled || account) setRoute("account");
    else setRoute(owner ? "sign-in" : "intro");
  }

  function decideTrial(accountId: string) {
    kv?.set("subscriptions.trial_choice." + accountId, "true");
    setRoute(!fresh ? "account" : null);
  }

  let panel = null;
  if (kv && !subscriptionsEnabled && screenRoute === "pin") {
    panel = <SubscriptionPinScreen mode="unlock" onBack={back}
      onSubmit={async (pin) => {
        const current = ++ticket.current;
        const error = await unlockParentPin(kv, LOCAL_PARENT_PIN_OWNER, pin);
        if (error || current !== ticket.current) return error;
        if (destination === "settings") session.openSettings();
        else if (destination === "content") session.openChoose();
        setRoute(null);
        return null;
      }} />;
  }
  if (kv && !subscriptionsEnabled && screenRoute === "account") {
    panel = account ? (
      <BackupScreen email={subscription.email} backup={backup} onBack={back}
        onSignOut={async (remove) => {
          await subscription.signOut(remove);
          backup.forget();
          back();
        }} />
    ) : (
      <ParentSignInScreen backup pair={subscription.pair} onBack={back}
        startupError={subscription.startupError}
        signIn={(onError) => subscription.signIn(onError, () => setRoute("account"))} />
    );
  }
  if (kv && subscriptionsEnabled) {
    switch (screenRoute) {
      case "intro":
        panel = (
          <ParentSignInScreen pair={null} onBack={back} startupError={subscription.startupError}
            enrollmentNotice
            signIn={async () => { setRoute("sign-in"); }} />
        );
        break;
      case "sign-in":
      case "recover": {
        const recovery = screenRoute === "recover";
        panel = (
          <ParentSignInScreen key={screenRoute} pair={subscription.pair} recovery={recovery}
            startupError={subscription.startupError}
            onBack={(!fresh || recovery) ? back : undefined}
            signIn={(onError) => subscription.signIn(onError, (id) => {
              if (recovery) clearParentPin(kv, id);
              if (!recovery) setDestination(fresh ? "setup" : "account");
              setRoute("pin");
            }, recovery ? parentId ?? undefined : undefined)} />
        );
        break;
      }
      case "pin":
        if (parentId) {
          const existing = hasParentPin(kv, parentId);
          panel = (
            <SubscriptionPinScreen key={parentId + existing} mode={existing ? "unlock" : "create"}
              onBack={route ? back : undefined}
              onRecover={existing ? () => setRoute("recover") : undefined}
              onSubmit={async (pin) => {
                const current = ++ticket.current;
                const error = existing ? await unlockParentPin(kv, parentId, pin) : await setParentPin(kv, parentId, pin);
                if (error || current !== ticket.current) return error;
                if (destination === "settings") session.openSettings();
                else if (destination === "content") session.openChoose();
                setRoute(destination === "account" ? "account" : null);
                return null;
              }} />
          );
        }
        break;
      case "trial":
        if (account) panel = (
          <TrialScreen onStart={async () => { await subscription.refresh(true); decideTrial(account); }}
            onSkip={() => decideTrial(account)} onBack={fresh ? undefined : back} />
        );
        break;
      case "account":
        if (account) panel = (
          <AccountScreen email={subscription.email} access={subscription.check?.access} premium={premium}
            onBack={back} onPlans={() => setRoute("plans")}
            onRestore={subscription.restore} onRefresh={() => subscription.refresh()}
            onTrial={subscription.check && !subscription.check.access.trialEndsAt
              ? () => setRoute("trial") : undefined}
            onSignOut={async () => { await subscription.signOut(); setRoute(null); closeSettings(); }}
            onDelete={async () => {
              await subscription.signOut(true);
              clearParentPin(kv, account);
              kv.delete(routineKey(account));
              kv.delete("subscriptions.trial_choice." + account);
              kv.set(enrollmentKey, "deleted");
              setRoute(null);
              closeSettings();
            }} />
        );
        break;
      case "plans":
        if (account) panel = (
          <PlansScreen account={account} onBack={back}
            onRefresh={() => subscription.refresh()} onSuccess={() => setRoute("account")} />
        );
        break;
      case "routines":
        if (account && session.basicPolicy) panel = (
          <WeeklyRoutineScreen initial={readLocal(kv, routineKey(account))} fallback={session.basicPolicy}
            onBack={back} onSave={(routine: WeeklyRoutine | null) => {
              if (!hasRoutines(subscription.check, deviceTime())) return "Your access ended. Choose a plan to save routines.";
              if (routine && (validatePolicy(routine.weekdays) || validatePolicy(routine.weekends))) return "Check the watch and break times.";
              if (routine) kv.set(routineKey(account), JSON.stringify(routine));
              else kv.delete(routineKey(account));
              setRoute(null);
              return null;
            }} />
        );
        break;
    }
  }

  return {
    analyticsPinOwner: catalogOnly ? parentId ?? null : null,
    panel, panelKey: screenRoute, catalogOnly, catalogAvailable, premium,
    loading: subscriptionsEnabled && subscription.loading && fresh,
    canBack: Boolean(route), back, openSettings, openManageContent,
    openAccount: subscriptionsEnabled || (subscriptionConfig.url && subscriptionConfig.key)
      ? openAccount : undefined,
    backupLabel: account ? "Settings backup · " + backup.status : "Save settings with Google",
    openRoutines: premium ? () => setRoute("routines") : undefined,
  };
}
