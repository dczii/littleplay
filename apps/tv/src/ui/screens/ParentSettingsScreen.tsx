import { useState, type ReactNode } from "react";
import {
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import QRCode from "react-native-qrcode-svg";
import { ENFORCEMENT_NOTE, type TimerSnapshot } from "@littleplay/core";
import { DurationStepper } from "../components/DurationStepper";
import { TvButton } from "../components/TvButton";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";

const PRIVACY_POLICY_URL =
  "https://github.com/dczii/90s-tv/blob/main/PRIVACY.md";

type Props = {
  snapshot: TimerSnapshot;
  allowlistCount: number;
  onChangePolicy: (watchMin: number, restMin: number) => string | null;
  onResetCycle: () => string | null;
  onManageContent: () => void;
  accountLabel: string;
  onAccount?: () => void;
  onRoutines?: () => void;
  catalogOnly?: boolean;
  onClose: () => void;
  phoneUrl: string | null;
  phoneLinkOffline: boolean;
};

/** app.json version and Android versionCode, e.g. "1.2.0 (3)". */
function appVersionLabel(): string {
  const config = Constants.expoConfig;
  if (!config?.version) return "Unknown";
  const build = config.android?.versionCode;
  return build == null ? config.version : `${config.version} (${build})`;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function ParentSettingsScreen(props: Props) {
  return Platform.isTV ? <TvParentSettings {...props} /> : <TouchParentSettings {...props} />;
}

function TvParentSettings({
  snapshot,
  allowlistCount,
  onChangePolicy,
  onResetCycle,
  onManageContent,
  accountLabel,
  onAccount,
  onRoutines,
  catalogOnly,
  onClose,
  phoneUrl,
  phoneLinkOffline,
}: Props) {
  const { s, compact } = useLayout();
  const [watchMin, setWatchMin] = useState(
    Math.round(snapshot.policy.watchDurationMs / 60_000),
  );
  const [restMin, setRestMin] = useState(
    Math.round(snapshot.policy.restDurationMs / 60_000),
  );
  const [editingPolicy, setEditingPolicy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remainingLabel =
    snapshot.phase === "Playing" || snapshot.phase === "Resting"
      ? formatRemaining(snapshot.remainingMs)
      : "—";
  const remainingHint =
    snapshot.phase === "Playing"
      ? "watch time remaining"
      : snapshot.phase === "Resting"
        ? "break time remaining"
        : snapshot.phase === "AwaitingConfirmation"
          ? "ready to continue"
          : "setup";

  return (
    <ScreenShell accessibilityLabel="Parent settings">
      <ScreenHeader section="Settings" title="Parent settings" />
      <MaybeScroll compact={compact}>
      <View
        style={[
          styles.columns,
          compact && styles.columnsCompact,
          { gap: s(24), marginTop: s(12) },
        ]}
      >
        <View
          style={[
            styles.mainPanel,
            {
              borderRadius: s(24),
              padding: s(28),
              gap: s(10),
              flex: 1.5,
            },
          ]}
        >
          {editingPolicy ? (
            <View style={[styles.editBlock, { gap: s(14) }]}>
              <Text style={[styles.sectionLabel, { fontSize: s(16) }]}>
                WATCH & BREAK
              </Text>
              <View
                style={[
                  styles.steppers,
                  compact && styles.steppersCompact,
                  { gap: s(16) },
                ]}
              >
                <DurationStepper
                  label="Watch time"
                  tone="watch"
                  valueMinutes={watchMin}
                  min={1}
                  max={60}
                  step={1}
                  focusedCard
                  onChange={(v) => {
                    setWatchMin(v);
                    setError(onChangePolicy(v, restMin));
                  }}
                />
                <DurationStepper
                  label="Break time"
                  tone="break"
                  valueMinutes={restMin}
                  min={1}
                  max={180}
                  step={1}
                  onChange={(v) => {
                    setRestMin(v);
                    setError(onChangePolicy(watchMin, v));
                  }}
                />
              </View>
              <TvButton
                label="Done editing"
                variant="secondary"
                onPress={() => setEditingPolicy(false)}
              />
            </View>
          ) : (
            <>
              <Text style={[styles.sectionLabel, { fontSize: s(16) }]}>
                WATCH & BREAK
              </Text>
              <SettingsRow
                label="Watch window"
                value={`${watchMin} minute${watchMin === 1 ? "" : "s"}`}
                icon="⏱"
                iconColor={colors.amber}
                s={s}
              />
              <Divider />
              <SettingsRow
                label="Break window"
                value={`${restMin} minute${restMin === 1 ? "" : "s"}`}
                icon="🧘"
                iconColor={colors.green}
                s={s}
              />
              <Divider />
              <Text
                style={[styles.sectionLabel, { fontSize: s(16), marginTop: s(8) }]}
              >
                CONTENT
              </Text>
              <Pressable
                onPress={onManageContent}
                style={({ focused }) => [
                  styles.manageHit,
                  {
                    borderRadius: s(16),
                    marginHorizontal: s(-8),
                    paddingHorizontal: s(8),
                  },
                  focused && styles.manageFocused,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Manage allowed content"
              >
                <SettingsRow
                  label="Manage allowed content"
                  value={`${allowlistCount} source${allowlistCount === 1 ? "" : "s"}`}
                  icon="▤"
                  mutedValue
                  iconColor={colors.offWhite}
                  s={s}
                />
              </Pressable>
              <Divider />
              <SettingsRow
                label="Content source"
                value="App catalog"
                icon="▶"
                iconColor={colors.offWhite}
                s={s}
              />
              <Divider />
              <View
                style={[
                  styles.phoneRow,
                  compact && styles.phoneRowCompact,
                  { gap: s(16), marginTop: s(8), marginBottom: s(4) },
                ]}
              >
                {phoneUrl ? (
                  <View
                    style={[
                      styles.qrCard,
                      {
                        borderRadius: s(8),
                        overflow: "hidden",
                      },
                    ]}
                    accessibilityLabel="QR code to edit YouTube links from another device"
                  >
                    <QRCode
                      value={phoneUrl}
                      size={compact ? 112 : s(240)}
                      color={colors.navy}
                      backgroundColor={colors.offWhite}
                      quietZone={4}
                    />
                  </View>
                ) : null}
                <Text
                  style={[
                    styles.phoneHint,
                    { fontSize: s(18), lineHeight: s(26) },
                  ]}
                >
                  {phoneLinkOffline
                    ? "Connect to Wi‑Fi"
                     : catalogOnly
                      ? "Same Wi‑Fi. Scan to choose built-in shows."
                      : "Same Wi‑Fi. Scan from another device to add or remove YouTube links."}
                </Text>
              </View>
              <Divider />
              <Pressable
                onPress={() => {
                  void Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
                    setError("Could not open the privacy policy.");
                  });
                }}
                style={({ focused }) => [
                  styles.manageHit,
                  {
                    borderRadius: s(16),
                    marginHorizontal: s(-8),
                    paddingHorizontal: s(8),
                  },
                  focused && styles.manageFocused,
                ]}
                accessibilityRole="link"
                accessibilityLabel="Open privacy policy"
              >
                <SettingsRow
                  label="Privacy policy"
                  value="View online"
                  icon="ⓘ"
                  mutedValue
                  iconColor={colors.muted}
                  s={s}
                />
              </Pressable>
              <Divider />
              <SettingsRow
                label="App version"
                value={appVersionLabel()}
                icon="ⓘ"
                mutedValue
                iconColor={colors.muted}
                s={s}
              />
            </>
          )}
        </View>
        <View
          style={[styles.sideCol, { gap: s(16) }, compact ? null : { flex: 0.85 }]}
        >
          <View
            style={[
              styles.cycleCard,
              {
                borderRadius: s(24),
                padding: s(28),
                gap: s(8),
                borderWidth: 4,
                borderColor: colors.coral,
              },
            ]}
          >
            <Text style={[styles.sectionLabel, { fontSize: s(16) }]}>
              CURRENT CYCLE
            </Text>
            <Text style={[styles.cycleTime, { fontSize: s(52) }]}>
              {remainingLabel}
            </Text>
            <Text style={[styles.cycleHint, { fontSize: s(18) }]}>
              {remainingHint}
            </Text>
          </View>
          <TvButton
            label="Edit timer policy"
            stretch
            onPress={() => setEditingPolicy(true)}
            {...({ hasTVPreferredFocus: true } as object)}
          />
          <TvButton
            label="Reset current cycle"
            variant="destructive"
            stretch
            onPress={() => setError(onResetCycle())}
          />
          {onRoutines ? <TvButton label="Weekly routines" variant="secondary" stretch onPress={onRoutines} /> : null}
          {onAccount ? <TvButton label={accountLabel} variant="secondary" stretch onPress={onAccount} /> : null}
          <TvButton label="Done" variant="secondary" stretch onPress={onClose} />
          {error ? (
            <Text style={[styles.error, { fontSize: s(16) }]}>{error}</Text>
          ) : null}
          <Text style={[styles.note, { fontSize: s(13), lineHeight: s(18) }]}>
            {ENFORCEMENT_NOTE}
          </Text>
        </View>
      </View>
      </MaybeScroll>
    </ScreenShell>
  );
}

function MaybeScroll({
  compact,
  children,
}: {
  compact: boolean;
  children: ReactNode;
}) {
  if (!compact) return children;
  return (
    <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

function SettingsRow({
  label,
  value,
  icon,
  iconColor,
  s,
  mutedValue,
}: {
  label: string;
  value: string;
  icon: string;
  iconColor: string;
  s: (n: number) => number;
  mutedValue?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Text
        style={[
          styles.rowIcon,
          { width: s(28), fontSize: s(24), color: iconColor },
        ]}
      >
        {icon}
      </Text>
      <Text
        style={[styles.rowLabel, { fontSize: s(22), marginLeft: s(12) }]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.rowValue,
          mutedValue && styles.rowValueMuted,
          { fontSize: s(20) },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

const styles = StyleSheet.create({
  scroll: { flex: 1, minHeight: 0 },
  columns: {
    flex: 1,
    flexDirection: "row",
    minHeight: 0,
  },
  columnsCompact: {
    flex: 0,
    flexGrow: 0,
    flexDirection: "column",
  },
  mainPanel: {
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.white10,
    minWidth: 0,
  },
  editBlock: { minHeight: 0 },
  steppers: { flexDirection: "row", minHeight: 0, maxHeight: "58%" },
  steppersCompact: { flexDirection: "column", maxHeight: undefined },
  sideCol: { minWidth: 0 },
  cycleCard: {
    backgroundColor: colors.panel,
  },
  sectionLabel: {
    color: colors.muted,
    fontWeight: "700",
    letterSpacing: 1,
  },
  cycleTime: { color: colors.offWhite, fontWeight: "700" },
  cycleHint: { color: colors.muted },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  manageHit: {
    borderWidth: 4,
    borderColor: "transparent",
  },
  manageFocused: {
    borderColor: colors.coral,
  },
  rowIcon: { textAlign: "center" },
  rowLabel: { color: colors.offWhite, fontWeight: "600", flex: 1 },
  rowValue: { color: colors.offWhite, fontWeight: "700" },
  rowValueMuted: { color: colors.muted, fontWeight: "600" },
  divider: {
    height: 1,
    backgroundColor: colors.white10,
    alignSelf: "stretch",
  },
  phoneRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  phoneRowCompact: {
    flexDirection: "column",
    alignItems: "flex-start",
  },
  qrCard: {
    backgroundColor: colors.offWhite,
  },
  phoneHint: {
    flex: 1,
    color: colors.offWhite,
    fontWeight: "600",
  },
  error: { color: colors.amber },
  note: { color: colors.muted, opacity: 0.8 },
});

function TouchParentSettings({
  snapshot,
  allowlistCount,
  onChangePolicy,
  onResetCycle,
  onManageContent,
  accountLabel,
  onAccount,
  onRoutines,
  catalogOnly,
  onClose,
  phoneUrl,
  phoneLinkOffline,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const available = width - insets.left - insets.right;
  const wide = available >= 640 && fontScale <= 1.3;
  const gutter = wide ? 28 : 16;
  const [error, setError] = useState<string | null>(null);
  const watch = Math.round(snapshot.policy.watchDurationMs / 60_000);
  const rest = Math.round(snapshot.policy.restDurationMs / 60_000);
  const playing = snapshot.phase === "Playing";
  const resting = snapshot.phase === "Resting";
  const active = playing || resting;

  return (
    <View style={[touch.screen, {
      paddingLeft: insets.left + gutter,
      paddingRight: insets.right + gutter,
      paddingTop: insets.top,
      paddingBottom: insets.bottom,
    }]}>
      <View style={touch.header}>
        <Text accessibilityRole="header" style={touch.title}>Parent settings</Text>
        <TouchButton label="Done" primary onPress={onClose} />
      </View>
      <ScrollView style={touch.scroll} contentContainerStyle={touch.body}>
        <View style={[touch.columns, wide && touch.wide]}>
          <View style={[touch.column, wide && touch.wideColumn]}>
            <View style={touch.card}>
              <Text accessibilityRole="header" style={touch.heading}>Watch & break</Text>
              <TouchDuration label="Watch time" value={watch} max={60} color={colors.amber}
                onChange={(next) => setError(onChangePolicy(next, rest))} />
              <TouchDuration label="Break time" value={rest} max={180} color={colors.green}
                onChange={(next) => setError(onChangePolicy(watch, next))} />
            </View>
            <View style={touch.card}>
              <Text accessibilityRole="header" style={touch.heading}>Allowed content</Text>
              <Text style={touch.detail}>
                {allowlistCount} {allowlistCount === 1 ? "source" : "sources"} · App catalog
              </Text>
              <TouchButton label={allowlistCount ? "Manage channels" : "Add a channel"}
                onPress={onManageContent} />
              {onRoutines ? <TouchButton label="Weekly routines" onPress={onRoutines} /> : null}
              {onAccount ? <TouchButton label={accountLabel} onPress={onAccount} /> : null}
            </View>
          </View>
          <View style={[touch.column, wide && touch.wideColumn]}>
            <View style={touch.card}>
              <Text accessibilityRole="header" style={touch.heading}>Current cycle</Text>
              <Text style={[touch.countdown, active && { color: playing ? colors.amber : colors.green }]}>
                {active ? formatRemaining(snapshot.remainingMs)
                  : snapshot.phase === "Setup" ? "Setup" : "Ready to continue"}
              </Text>
              {active ? <Text style={touch.detail}>{playing ? "Watch time left" : "Break time left"}</Text> : null}
              <TouchButton label="Reset current cycle" onPress={() => setError(onResetCycle())} />
            </View>
            <View style={touch.card}>
              <Text accessibilityRole="header" style={touch.heading}>Manage from another device</Text>
              <View style={touch.qrRow}>
                {phoneUrl ? (
                  <View style={touch.qr} accessibilityLabel="QR code to manage YouTube links">
                    <QRCode value={phoneUrl} size={88} quietZone={12}
                      color={colors.navy} backgroundColor={colors.offWhite} />
                  </View>
                ) : null}
                <Text style={[touch.detail, touch.qrHint]}>
                  {phoneLinkOffline ? "Connect to Wi-Fi to share the settings link."
                    : phoneUrl ? catalogOnly
                      ? "Scan on the same Wi-Fi to choose built-in shows."
                      : "Scan on a device on the same Wi-Fi to manage YouTube links."
                    : "Preparing the settings link…"}
                </Text>
              </View>
            </View>
          </View>
        </View>
        <View style={touch.footer}>
          <Text style={touch.detail}>{ENFORCEMENT_NOTE}</Text>
          <View style={touch.footerRow}>
            <TouchButton label="Privacy policy" role="link" onPress={() => {
              void Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
                setError("Could not open the privacy policy.");
              });
            }} />
            <Text style={touch.detail}>Version {appVersionLabel()}</Text>
          </View>
        </View>
      </ScrollView>
      {error ? <Text accessibilityLiveRegion="polite" style={touch.error}>{error}</Text> : null}
    </View>
  );
}

function TouchDuration({ label, value, max, color, onChange }: {
  label: string;
  value: number;
  max: number;
  color: string;
  onChange: (value: number) => void;
}) {
  return (
    <View style={touch.duration}>
      <View style={touch.durationCopy}>
        <Text style={[touch.detail, { color }]}>{label}</Text>
        <Text accessibilityLiveRegion="polite" style={touch.durationValue}>{value} min</Text>
      </View>
      <View style={touch.steps}>
        <TouchButton label={`Decrease ${label.toLowerCase()}`} text="−"
          disabled={value <= 1} onPress={() => onChange(value - 1)} />
        <TouchButton label={`Increase ${label.toLowerCase()}`} text="+"
          disabled={value >= max} onPress={() => onChange(value + 1)} />
      </View>
    </View>
  );
}

function TouchButton({ label, text = label, primary, disabled, role = "button", onPress }: {
  label: string;
  text?: string;
  primary?: boolean;
  disabled?: boolean;
  role?: "button" | "link";
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label}
      accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      android_ripple={{ color: primary ? colors.coralDark : colors.white20 }}
      style={({ pressed, focused }) => [
        touch.button, primary && touch.primary, focused && touch.focused,
        disabled && touch.disabled, pressed && touch.pressed,
      ]}>
      <Text style={[touch.buttonText, text !== label && touch.stepText,
        primary && touch.primaryText]}>{text}</Text>
    </Pressable>
  );
}

const touch = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.navy },
  header: {
    width: "100%", maxWidth: 960, alignSelf: "center", flexDirection: "row",
    alignItems: "center", justifyContent: "space-between", gap: 12, paddingVertical: 12,
  },
  title: { color: colors.offWhite, fontSize: 28, fontWeight: "700", flexShrink: 1 },
  scroll: { flex: 1 },
  body: { width: "100%", maxWidth: 960, alignSelf: "center", gap: 20, paddingBottom: 20 },
  columns: { gap: 16 },
  wide: { flexDirection: "row", alignItems: "flex-start" },
  column: { minWidth: 0, gap: 16 },
  wideColumn: { flex: 1 },
  card: {
    backgroundColor: colors.panel, borderColor: colors.white10, borderWidth: 1,
    borderRadius: 20, padding: 16, gap: 10,
  },
  heading: { color: colors.offWhite, fontSize: 17, fontWeight: "700" },
  detail: { color: colors.muted, fontSize: 14 },
  countdown: { color: colors.offWhite, fontSize: 26, fontWeight: "700", fontVariant: ["tabular-nums"] },
  duration: {
    flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8,
    borderTopWidth: 1, borderColor: colors.white10, paddingTop: 10,
  },
  durationCopy: { flexGrow: 1, flexShrink: 1 },
  durationValue: { color: colors.offWhite, fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] },
  steps: { flexDirection: "row", gap: 8 },
  button: {
    minHeight: 48, minWidth: 48, paddingHorizontal: 12, paddingVertical: 6,
    alignItems: "center", justifyContent: "center", backgroundColor: colors.panel2,
    borderRadius: 12, borderWidth: 1, borderColor: colors.white20, overflow: "hidden",
  },
  primary: { backgroundColor: colors.coral, borderColor: colors.coral },
  primaryText: { color: colors.navy },
  focused: { borderColor: colors.offWhite },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  buttonText: { color: colors.offWhite, fontSize: 15, fontWeight: "700", textAlign: "center" },
  stepText: { fontSize: 22 },
  qrRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  qr: { backgroundColor: colors.offWhite, borderRadius: 8, overflow: "hidden" },
  qrHint: { flex: 1 },
  footer: { gap: 10 },
  footerRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 12 },
  error: { color: colors.amber, fontSize: 14, paddingVertical: 8 },
});
