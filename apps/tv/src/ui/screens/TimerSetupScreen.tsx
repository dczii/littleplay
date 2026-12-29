import { DEFAULT_POLICY, MS_PER_MINUTE } from "@littleplay/core";
import { analytics } from "../../analytics";
import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { DurationStepper } from "../components/DurationStepper";
import { QuietLink, TvButton } from "../components/TvButton";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";
import type { BreakMusic } from "../../music/useBreakMusic";
import { SetupSpotlight } from "../tour/SetupSpotlight";

type Props = {
  sharing?: React.ReactNode;
  music: BreakMusic;
  onSave: (watchMin: number, restMin: number) => string | null;
  phoneUrl: string | null;
  phoneLinkOffline: boolean;
  catalogOnly?: boolean;
  tour?: { step: number; onPrevious: () => void; onNext: () => void; onSkip: () => void };
};

export function TimerSetupScreen({
  sharing,
  music,
  onSave,
  phoneUrl,
  phoneLinkOffline,
  catalogOnly = false,
  tour,
}: Props) {
  const { s, compact } = useLayout();
  const [watchMin, setWatchMin] = useState(DEFAULT_POLICY.watchDurationMs / MS_PER_MINUTE);
  const [restMin, setRestMin] = useState(DEFAULT_POLICY.restDurationMs / MS_PER_MINUTE);
  const [error, setError] = useState<string | null>(null);
  const wifiHint = phoneLinkOffline
    ? "Connect to Wi‑Fi"
    : catalogOnly
      ? "Scan on the same Wi‑Fi to choose Popular and New videos."
      : "Same Wi‑Fi. Scan from another device to choose videos or add YouTube links.";
  const watch = (
    <DurationStepper
      label="Watch time"
      touchTour={Boolean(tour)}
      tone="watch"
      valueMinutes={watchMin}
      min={1}
      max={60}
      step={1}
      focusedCard
      onChange={next => {
        analytics.action(next > watchMin ? "setup.increase" : "setup.decrease");
        setWatchMin(next);
      }}
    />
  );
  const rest = (
    <DurationStepper
      label="Break time"
      touchTour={Boolean(tour)}
      tone="break"
      valueMinutes={restMin}
      min={1}
      max={180}
      step={1}
      onChange={next => {
        analytics.action(next > restMin ? "setup.increase" : "setup.decrease");
        setRestMin(next);
      }}
    />
  );
  const save = (
    <TvButton
      minTouchSize={tour ? 48 : 0}
      stretch={Boolean(tour)}
      label={catalogOnly ? "Choose shows" : "Save timers"}
      onPress={() => {
        analytics.action("setup.save");
        const err = onSave(watchMin, restMin);
        if (err) setError(err);
      }}
      {...({ hasTVPreferredFocus: true } as object)}
    />
  );
  const errorLabel = error ? <Text style={styles.error}>{error}</Text> : null;
  const region = (
    <>
      <View
        style={[
          styles.steppers,
          compact && styles.steppersCompact,
          { gap: s(24) },
        ]}
      >
        {watch}
        {rest}
      </View>
      <View
        style={[
          styles.qrPanel,
          compact && styles.qrPanelCompact,
          { borderRadius: s(24), padding: s(20), gap: s(12) },
        ]}
      >
        {phoneUrl ? (
          <View
            style={[styles.qrCard, { borderRadius: s(8) }]}
            accessibilityLabel={
              catalogOnly
                ? "QR code to choose Popular and New videos"
                : "QR code to add YouTube links from another device"
            }
          >
            <QRCode
              value={phoneUrl}
              size={compact ? 148 : s(460)}
              color={colors.navy}
              backgroundColor={colors.offWhite}
              quietZone={4}
            />
          </View>
        ) : null}
        <Text style={[styles.hint, { fontSize: s(18), lineHeight: s(26) }]}>
          {wifiHint}
        </Text>
      </View>
    </>
  );

  if (tour) {
    return (
      <ScreenShell accessibilityLabel="Timer setup">
        <View style={styles.tourHeader} importantForAccessibility="no-hide-descendants">
          <ScreenHeader section="Parent setup" title="Set a healthy rhythm" />
        </View>
        <SetupSpotlight {...tour} watch={watch} rest={rest} save={save} error={errorLabel} />
      </ScreenShell>
    );
  }

  return (
    <ScreenShell accessibilityLabel="Timer setup">
      <ScreenHeader
        section="Parent setup"
        title="Set a healthy rhythm"
        subtitle={
          catalogOnly
            ? "Set watch and break time, then choose your shows."
            : compact
              ? "Choose watch and break time. Add shows in the app, or scan the code from another device on this Wi‑Fi."
              : "Choose watch and break time. Scan the code to add shows from your phone."
        }
      />
      {compact ? (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.body,
            styles.bodyCompact,
            { gap: s(24), marginTop: s(20), flexGrow: 1 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {region}
        </ScrollView>
      ) : (
        <View style={[styles.body, { gap: s(24), marginTop: s(20), flex: 1 }]}>
          {region}
        </View>
      )}
      <View style={[styles.footer, { paddingTop: s(16) }]}>
        <View style={styles.options}>
          <QuietLink
            label={music.on ? "Break music on" : "Break music off"}
            onPress={music.toggle}
          />
          {sharing}
        </View>
        {error ? (
          <Text style={[styles.error, { fontSize: s(18) }]}>{error}</Text>
        ) : (
          <View />
        )}
        {save}
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  tourHeader: { opacity: 0.45 },
  scroll: { flex: 1, minHeight: 0 },
  body: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "stretch",
    minHeight: 0,
  },
  bodyCompact: { flexDirection: "column" },
  steppers: {
    flex: 1,
    flexDirection: "row",
    minHeight: 0,
    maxHeight: "70%",
  },
  steppersCompact: {
    flexDirection: "column",
    maxHeight: undefined,
  },
  qrPanel: {
    flex: 1,
    backgroundColor: colors.panel,
    borderWidth: 1,
    borderColor: colors.white10,
    alignItems: "center",
    justifyContent: "center",
  },
  qrPanelCompact: { flex: 0 },
  qrCard: {
    backgroundColor: colors.offWhite,
    overflow: "hidden",
  },
  hint: {
    color: colors.offWhite,
    fontWeight: "600",
    textAlign: "center",
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    flexShrink: 0,
    marginTop: "auto",
  },
  options: { flexDirection: "row", flexWrap: "wrap", alignItems: "center" },
  error: { color: colors.amber },
});
