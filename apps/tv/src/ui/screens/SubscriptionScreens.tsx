import { useEffect, useState, type ReactNode } from "react";
import { Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import type { TimerPolicy } from "@littleplay/core";
import type { useBackup } from "../../subscriptions/useBackup";
import type { BackupSection, BackupSettings } from "../../subscriptions/backup";
import type { Access, TvPair } from "../../subscriptions/backend";
import { verifyPurchase } from "../../subscriptions/backend";
import { listPlans, purchasePlan, type StorePlan } from "../../subscriptions/native";
import type { WeeklyRoutine } from "../../subscriptions/access";
import { colors, useLayout } from "../../theme/tokens";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { TvButton } from "../components/TvButton";
import { DurationStepper } from "../components/DurationStepper";

const plans = [
  { id: "weekly-prepaid", title: "7-day pass", terms: "One payment. Ends after 7 days." },
  { id: "quarterly", title: "3 months", terms: "Renews every 3 months until canceled." },
  { id: "annual", title: "1 year", terms: "Renews yearly until canceled." },
];

function Frame({ title, subtitle, children, onBack, status }: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  onBack?: () => void;
  status?: string;
}) {
  const { s } = useLayout();
  return (
    <ScreenShell accessibilityLabel={title}>
      <ScreenHeader section="Parents" title={title} subtitle={subtitle} />
      <ScrollView contentContainerStyle={{ gap: s(16), paddingTop: s(20), paddingBottom: s(16) }}>
        {children}
      </ScrollView>
      {status ? <Text accessibilityLiveRegion="polite" style={{ color: colors.amber, fontSize: s(22), marginBottom: s(8) }}>{status}</Text> : null}
      {onBack ? <TvButton label="Back" variant="secondary" onPress={onBack} /> : null}
    </ScreenShell>
  );
}

function Detail({ children }: { children: ReactNode }) {
  const { s } = useLayout();
  return <Text style={{ color: colors.muted, fontSize: s(23), lineHeight: s(32) }}>{children}</Text>;
}

function useAction() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setStatus("");
    try {
      await action();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, status, setStatus };
}

export function ParentSignInScreen({ backup, pair, signIn, startupError, onBack, recovery, enrollmentNotice }: {
  backup?: boolean;
  pair: TvPair | null;
  signIn: (onError: (error: string) => void) => Promise<void>;
  startupError?: string | null;
  onBack?: () => void;
  recovery?: boolean;
  enrollmentNotice?: boolean;
}) {
  const { s } = useLayout();
  const { run, busy, status, setStatus } = useAction();
  return (
    <Frame title={recovery ? "Recover parent PIN" : "Parent sign-in"}
      subtitle={backup ? "Save your times and shows with Google" : "Use your Google account to access your trial and purchases."}
      status={status || startupError || undefined} onBack={onBack}>
      {backup ? <Detail>Sign-in is optional. LittlePlay backs up your watch and break times and your chosen shows. Everything else stays on this device.</Detail> : null}
      {enrollmentNotice ? <Detail>Enrollment uses the built-in show list. Your saved custom shows stay on this device.</Detail> : null}
      {pair ? (
        <View style={{ gap: s(12) }}>
          <View style={[styles.qr, { padding: s(10) }]}>
            <QRCode value={pair.verificationUrl} size={s(210)} quietZone={4} />
          </View>
          <Detail>Open {pair.verificationUrl} on your phone and enter this code.</Detail>
          <Text selectable style={{ color: colors.offWhite, fontSize: s(48), fontWeight: "700" }}>{pair.userCode}</Text>
          <Detail>Waiting for Google to confirm your sign-in…</Detail>
        </View>
      ) : null}
      <TvButton label={busy ? "Opening Google…" : pair ? "Get a new code" : "Continue with Google"}
        disabled={busy || Boolean(startupError)} onPress={() => void run(() => signIn(setStatus))} />
    </Frame>
  );
}

export function TrialScreen({ onStart, onSkip, onBack }: {
  onStart: () => Promise<void>;
  onSkip: () => void;
  onBack?: () => void;
}) {
  const { run, busy, status } = useAction();
  return (
    <Frame title="Try LittlePlay for 7 days" onBack={onBack} status={status}>
      <Detail>Set different watch and break times for weekdays and weekends. Pick from the built-in shows.</Detail>
      <Detail>The trial starts when you choose Start. After seven days, the basic timer and built-in shows stay available. No payment details or automatic charge.</Detail>
      <TvButton label={busy ? "Starting…" : "Start 7-day trial"} disabled={busy} onPress={() => void run(onStart)} />
      <TvButton label="Use basic" variant="secondary" disabled={busy} onPress={onSkip} />
    </Frame>
  );
}

function date(label: string, value: string) {
  return label + " " + new Date(value).toLocaleDateString();
}

export function AccountScreen({ email, access, premium, onPlans, onRestore, onTrial, onSignOut, onDelete, onBack, onRefresh }: {
  email?: string;
  access?: Access;
  premium: boolean;
  onPlans: () => void;
  onRestore: () => Promise<number>;
  onTrial?: () => void;
  onSignOut: () => Promise<void>;
  onDelete: () => Promise<void>;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}) {
  const { run, busy, status, setStatus } = useAction();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const plan = plans.find((item) => item.id === access?.plan);
  const planStatus = premium && access?.paidUntil
    ? date(access.autoRenews ? "Renews" : "Access ends", access.paidUntil)
    : access?.trialEndsAt
      ? premium ? date("Trial ends", access.trialEndsAt) : "Trial ended · Basic"
      : "Basic";
  return (
    <Frame title={confirmDelete ? "Delete LittlePlay account?" : "Account & plan"} onBack={onBack} status={status}>
      {confirmDelete ? (
        <>
          <Detail>This removes your LittlePlay account. Cancel an active subscription in Google Play to stop future charges.</Detail>
          <TvButton label="Delete account" variant="destructive" disabled={busy} onPress={() => void run(onDelete)} />
          <TvButton label="Keep account" variant="secondary" disabled={busy} onPress={() => setConfirmDelete(false)} />
        </>
      ) : (
        <>
          {email ? <Detail>{email}</Detail> : null}
          <Detail>{plan && premium ? plan.title + " · " : ""}{access ? planStatus : "Checking access…"}</Detail>
          <TvButton label="Choose a plan" disabled={busy} onPress={onPlans} />
          {onTrial ? <TvButton label="Try 7 days free" variant="secondary" disabled={busy} onPress={onTrial} /> : null}
          <TvButton label="Restore purchases" variant="secondary" disabled={busy} onPress={() => void run(async () => {
            const count = await onRestore();
            setStatus(count ? "Purchase restored." : "No new purchases to restore.");
          })} />
          <TvButton label="Manage in Google Play" variant="secondary" onPress={() => void run(() =>
            Linking.openURL("https://play.google.com/store/account/subscriptions?sku=littleplay_plus&package=com.littleplay.tv"))} />
          {!access ? <TvButton label="Refresh access" variant="secondary" disabled={busy} onPress={() => void run(onRefresh)} /> : null}
          <TvButton label="Sign out" variant="secondary" disabled={busy} onPress={() => void run(onSignOut)} />
          <TvButton label="Delete account" variant="secondary" disabled={busy} onPress={() => setConfirmDelete(true)} />
        </>
      )}
    </Frame>
  );
}

export function PlansScreen({ account, onRefresh, onSuccess, onBack }: {
  account: string;
  onRefresh: () => Promise<void>;
  onSuccess: () => void;
  onBack: () => void;
}) {
  const [store, setStore] = useState<StorePlan[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const { run, busy, status, setStatus } = useAction();
  useEffect(() => {
    let active = true;
    listPlans().then((result) => { if (active) setStore(result); })
      .catch(() => { if (active) setLoadError(true); });
    return () => { active = false; };
  }, [reload]);

  return (
    <Frame title="Choose a plan" subtitle="Every plan unlocks weekday and weekend routines." onBack={busy ? undefined : onBack} status={status}>
      {plans.map((plan) => {
        const option = store?.find((item) => item.id === plan.id);
        return (
          <View key={plan.id} style={styles.plan}>
            <TvButton label={plan.title + (option ? " · " + option.price : "")} disabled={busy || !option}
              onPress={() => void run(async () => {
                const result = await purchasePlan(plan.id, account);
                if (result.status === "canceled") return setStatus("Checkout canceled.");
                if (result.status === "pending") return setStatus("Payment pending. Access updates after Google Play confirms payment.");
                if (!result.purchaseToken) throw new Error("Purchase details unavailable. Use Restore purchases.");
                const verified = await verifyPurchase(result.purchaseToken);
                await onRefresh();
                if (verified.pending) return setStatus("Payment is still pending.");
                onSuccess();
              })} />
            <Detail>{plan.terms}</Detail>
          </View>
        );
      })}
      {loadError || store?.length === 0 ? (
        <>
          <Detail>Google Play plans are unavailable for this account or device.</Detail>
          <TvButton label="Retry" variant="secondary" onPress={() => { setLoadError(false); setStore(null); setReload(reload + 1); }} />
        </>
      ) : !store ? <Detail>Loading Google Play prices…</Detail> : null}
    </Frame>
  );
}

export function WeeklyRoutineScreen({ initial, fallback, onSave, onBack }: {
  initial: WeeklyRoutine | null;
  fallback: TimerPolicy;
  onSave: (routine: WeeklyRoutine | null) => string | null;
  onBack: () => void;
}) {
  const [value, setValue] = useState(initial ?? { weekdays: fallback, weekends: fallback });
  const [status, setStatus] = useState("");
  const { s, compact } = useLayout();
  const groups = [{ key: "weekdays", label: "Weekdays" }, { key: "weekends", label: "Weekends" }] as const;
  return (
    <Frame title="Weekly routines" subtitle="These times take effect at the start of the next watch cycle." onBack={onBack} status={status}>
      {groups.map(({ key, label }) => (
        <View key={key} style={{ gap: s(12) }}>
          <Detail>{label}</Detail>
          <View style={{ flexDirection: compact ? "column" : "row", gap: s(12) }}>
            <DurationStepper label="Watch time" min={1} max={60} step={1}
              valueMinutes={value[key].watchDurationMs / 60000}
              onChange={(n) => setValue({ ...value, [key]: { ...value[key], watchDurationMs: n * 60000 } })} />
            <DurationStepper label="Break time" min={1} max={180} step={1} tone="break"
              valueMinutes={value[key].restDurationMs / 60000}
              onChange={(n) => setValue({ ...value, [key]: { ...value[key], restDurationMs: n * 60000 } })} />
          </View>
        </View>
      ))}
      <TvButton label="Save routine" onPress={() => setStatus(onSave(value) ?? "")} />
      {initial ? <TvButton label="Use basic timer" variant="secondary" onPress={() => setStatus(onSave(null) ?? "")} /> : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  qr: { alignSelf: "flex-start", backgroundColor: "#fff", borderRadius: 8 },
  plan: { gap: 4 },
});

export function BackupScreen({ email, backup, onBack, onSignOut }: {
  email?: string;
  backup: ReturnType<typeof useBackup>;
  onBack: () => void;
  onSignOut: (remove: boolean) => Promise<void>;
}) {
  const { run, busy, status } = useAction();
  const [confirm, setConfirm] = useState(false);
  const { conflicts, local } = backup;
  const pending = busy || backup.status === "Saving…";
  const times = (value: BackupSettings["times"]) => `Watch ${value.watch} min · Break ${value.rest} min`;
  const shows = (value: BackupSettings["shows"]) => `${value.length} ${value.length === 1 ? "show" : "shows"}`;
  const choose = (section: BackupSection, keep: "device" | "account") =>
    void run(() => backup.sync({ section, keep }));
  return (
    <Frame title="Settings backup" subtitle={email} onBack={onBack} status={status || backup.status}>
      {local ? <Detail>This device · {times(local.times)} · {shows(local.shows)}</Detail> : null}
      {conflicts.times ? (
        <>
          <Detail>Your account has different times · {times(conflicts.times)}</Detail>
          <TvButton label="Use account times" disabled={pending} onPress={() => choose("times", "account")} />
          <TvButton label="Keep this device's times" variant="secondary" disabled={pending}
            onPress={() => choose("times", "device")} />
        </>
      ) : null}
      {conflicts.shows ? (
        <>
          <Detail>Your account has a different show list · {shows(conflicts.shows)}</Detail>
          <TvButton label="Use account shows" disabled={pending} onPress={() => choose("shows", "account")} />
          <TvButton label="Keep this device's shows" variant="secondary" disabled={pending}
            onPress={() => choose("shows", "device")} />
        </>
      ) : null}
      {!conflicts.times && !conflicts.shows ? (
        <TvButton label="Sync now" disabled={pending} onPress={() => void run(() => backup.sync())} />
      ) : null}
      <TvButton label="Sign out and keep device settings" variant="secondary" disabled={busy}
        onPress={() => void run(() => onSignOut(false))} />
      {confirm ? <Detail>This permanently deletes your LittlePlay account and backup. Your Google account stays intact.</Detail> : null}
      <TvButton label={confirm ? "Confirm permanent deletion" : "Delete LittlePlay account"}
        variant="secondary" disabled={busy}
        onPress={() => confirm ? void run(() => onSignOut(true)) : setConfirm(true)} />
    </Frame>
  );
}
