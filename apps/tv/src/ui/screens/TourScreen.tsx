import { Platform, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { phoneBackupEnabled } from "../../subscriptions/config";
import { colors, useLayout } from "../../theme/tokens";
import { BrandRow, ScreenShell } from "../components/ScreenChrome";
import { QuietLink, TvButton } from "../components/TvButton";
import { ScreenFade } from "../motion/ScreenFade";

type Props = {
  step: number;
  onStep: (step: number) => void;
  onDismiss: () => void;
  catalogOnly: boolean;
};

function TourPreview({ step, size }: { step: number; size: number }) {
  return (
    <Svg width={size} height={size * 0.8} viewBox="0 0 400 320" accessible={false}>
      <Circle cx="200" cy="160" r="158" fill={colors.white10} />
      <Path d="M152 278H248M181 250L174 278M219 250L226 278"
        stroke={colors.muted} strokeWidth="10" strokeLinecap="round" />
      <Rect x="18" y="40" width="364" height="214" rx="25" fill={colors.navy}
        stroke={colors.muted} strokeWidth="6" />
      {step === 0 ? (
        <>
          <Path d="M200 76A71 71 0 0 1 261.5 182.5" stroke={colors.amber}
            strokeWidth="15" strokeLinecap="round" fill="none" />
          <Path d="M249 198A71 71 0 1 1 182 78" stroke={colors.green}
            strokeWidth="15" strokeLinecap="round" fill="none" />
          <Path d="M187 124L224 147L187 170Z" fill={colors.coral}
            stroke={colors.coral} strokeWidth="7" strokeLinejoin="round" />
        </>
      ) : step === 1 ? (
        <>
          <Rect x="42" y="91" width="84" height="112" rx="12" fill={colors.panel2} />
          <Rect x="274" y="91" width="84" height="112" rx="12" fill={colors.panel2} />
          <Circle cx="84" cy="147" r="23" fill={colors.amber} />
          <Path d="M294 167L316 124L338 167Z" fill={colors.green} />
          <Rect x="142" y="75" width="116" height="144" rx="16"
            fill={colors.coralDark} stroke={colors.coral} strokeWidth="6" />
          <Path d="M174 146L192 164L226 130" fill="none" stroke={colors.offWhite}
            strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : step === 3 ? (
        <>
          <Circle cx="187" cy="116" r="32" fill={colors.amber} />
          <Path d="M123 210a64 54 0 0 1 128 0Z" fill={colors.amber} />
          <Circle cx="247" cy="187" r="34" fill={colors.green} stroke={colors.navy} strokeWidth="6" />
          <Path d="M234 187l9 9 17-18" stroke={colors.navy} strokeWidth="6"
            strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      ) : (
        <>
          <Path d="M205 81A65 65 0 1 0 267 161A61 61 0 0 1 205 81Z" fill={colors.green} />
          <Path d="M251 84Q253 106 275 108Q253 110 251 132Q249 110 227 108Q249 106 251 84"
            fill={colors.amber} />
          <Circle cx="117" cy="101" r="5" fill={colors.amber} />
          <Circle cx="288" cy="202" r="4" fill={colors.offWhite} />
        </>
      )}
    </Svg>
  );
}

export function TourScreen({ step, onStep, onDismiss, catalogOnly }: Props) {
  const { s, width, height } = useLayout();
  const steps = [
    {
      title: "Set watch and break times",
      body: "Use + and − to choose how long your child can watch and how long each break lasts. You can change both in Parent settings.",
      color: colors.amber,
    },
    {
      title: "Choose what plays",
      body: catalogOnly
        ? "After setting the timers, browse Popular and New in Choose playlists. Select the videos you want to start with."
        : Platform.isTV
          ? "Scan the code on the timer setup screen with a phone on the same Wi-Fi to add YouTube links. You can also add shows in Parent settings."
          : "After saving your timers, open Parent settings and select Add a channel to choose the videos to start with.",
      color: colors.coral,
    },
    {
      title: "Take a break",
      body: "When watch time runs out, LittlePlay stops the video and counts down the break. Select Continue watching, then use the YouTube play button when you’re ready.",
      color: colors.green,
    },
  ];
  if (phoneBackupEnabled) {
    steps.push({
      title: "Back up with Google",
      body: "After setup, open Parent settings and scan the QR code. Tap Sign in with Google on your phone, check the TV code, then choose your Gmail account on Google.",
      color: colors.amber,
    });
  }
  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <ScreenShell atmosphere="welcome" accessibilityLabel="LittlePlay parent tour">
      <BrandRow section={`Quick tour · ${step + 1} of ${steps.length}`} />
      <View style={styles.main}>
        <ScreenFade screenKey={String(step)}>
          <View style={[styles.preview, { gap: s(72) }]}>
            <View accessibilityLiveRegion="polite" accessible style={[styles.copy, { gap: s(28) }]}>
              <View style={styles.row}>
                {steps.map(({ title }, index) => (
                  <View key={title} style={{
                    backgroundColor: index === step ? current.color : colors.white20,
                    width: s(64), height: 5, borderRadius: 3,
                  }} />
                ))}
              </View>
              <Text accessibilityRole="header" style={[styles.title, { fontSize: s(72) }]}>
                {current.title}
              </Text>
              <Text style={[styles.body, { fontSize: Math.max(14, s(36)), lineHeight: Math.max(19, s(52)) }]}>
                {current.body}
              </Text>
            </View>
            <TourPreview step={step} size={Math.min(width * 0.34, height * 0.6)} />
          </View>
        </ScreenFade>
      </View>
      <View style={styles.footer}>
        <QuietLink label="Skip tour" onPress={onDismiss} />
        <View style={[styles.row, { gap: s(24) }]}>
          {step > 0 && (
            <TvButton variant="secondary" label="Back" onPress={() => onStep(step - 1)} />
          )}
          <TvButton
            label={last ? "Set timers" : "Next"}
            onPress={last ? onDismiss : () => onStep(step + 1)}
            {...({ hasTVPreferredFocus: true } as object)}
          />
        </View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  main: { flex: 1 },
  preview: { flex: 1, flexDirection: "row", alignItems: "center" },
  copy: { flex: 1 },
  title: { color: colors.offWhite, fontWeight: "800" },
  body: { color: colors.offWhite },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
});
