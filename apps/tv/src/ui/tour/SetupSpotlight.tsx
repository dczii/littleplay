import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import Animated, { FadeIn, useReducedMotion } from "react-native-reanimated";
import { colors } from "../../theme/tokens";
import { duration } from "../../theme/motion";
import { setupTourSteps, type SetupTourTarget } from "./setupTour";

type Props = {
  step: number;
  watch: ReactNode;
  rest: ReactNode;
  save: ReactNode;
  error: ReactNode;
  onPrevious: () => void;
  onNext: () => void;
  onSkip: () => void;
};

function TourButton({ label, onPress, primary = false }: {
  label: string; onPress: () => void; primary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primary, pressed && styles.pressed]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

/**
 * A docked tooltip keeps the real controls unobstructed even on short landscape phones.
 * Each target owns its scrim and spotlight, so there is no asynchronous window measurement.
 */
export function SetupSpotlight({ step, watch, rest, save, error, onPrevious, onNext, onSkip }: Props) {
  const current = setupTourSteps[step] ?? setupTourSteps[0];
  const reduced = useReducedMotion();
  const { width } = useWindowDimensions();
  const sideBySide = width >= 560;
  const scroll = useRef<ScrollView>(null);
  const tooltipScroll = useRef<ScrollView>(null);
  const offsets = useRef<Partial<Record<SetupTourTarget, number>>>({});
  const activeTarget = current.id;

  const reveal = useCallback(() => {
    const y = offsets.current[activeTarget];
    if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 4), animated: false });
  }, [activeTarget]);

  useEffect(() => {
    reveal();
    tooltipScroll.current?.scrollTo({ y: 0, animated: false });
  }, [reveal, sideBySide]);

  const targets = { watch, break: rest, save: <>{save}{error}</> };
  return (
    <View style={[styles.layout, !sideBySide && styles.stacked]}>
      <ScrollView ref={scroll} style={styles.targets} contentContainerStyle={styles.targetContent}
        onLayout={reveal} onContentSizeChange={reveal}
        showsVerticalScrollIndicator={false}>
        {setupTourSteps.map(({ id }) => {
          const active = id === current.id;
          return (
            <View key={id} onLayout={event => {
              offsets.current[id] = event.nativeEvent.layout.y;
              if (active) reveal();
            }} style={[styles.targetOuter, sideBySide && styles.targetGutter]}>
              <View style={[styles.target, active && styles.highlight]}>
                <View pointerEvents={active ? "auto" : "none"}
                  importantForAccessibility={active ? "auto" : "no-hide-descendants"}>
                  {targets[id]}
                </View>
                {!active && <Animated.View entering={reduced ? undefined : FadeIn.duration(duration.fast)}
                  pointerEvents="auto" style={styles.scrim} importantForAccessibility="no-hide-descendants" />}
              </View>
              {active && sideBySide && <View pointerEvents="none" style={styles.arrow} />}
            </View>
          );
        })}
      </ScrollView>
      <View style={[styles.tooltip, sideBySide ? styles.sideTooltip : styles.bottomTooltip]}>
        <ScrollView ref={tooltipScroll} style={styles.tooltipScroll}
          contentContainerStyle={styles.tooltipContent}>
          <Animated.View key={current.id} entering={reduced ? undefined : FadeIn.duration(duration.screen)}
            style={styles.copy}>
            <Text style={styles.progress}>Step {step + 1} of {setupTourSteps.length}</Text>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.title}>{current.title}</Text>
            <Text style={styles.body}>{current.body}</Text>
          </Animated.View>
        </ScrollView>
        <View style={styles.actions}>
          <TourButton label="Skip" onPress={onSkip} />
          {step > 0 && <TourButton label="Previous" onPress={onPrevious} />}
          <TourButton label={step === setupTourSteps.length - 1 ? "Got it!" : "Next"} onPress={onNext} primary />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  layout: { flex: 1, minHeight: 0, flexDirection: "row", gap: 12, paddingTop: 8 },
  stacked: { flexDirection: "column" },
  targets: { flex: 1, minWidth: 0, minHeight: 0 },
  targetContent: { gap: 8, paddingVertical: 4 },
  targetOuter: { position: "relative" },
  targetGutter: { paddingRight: 12 },
  target: { borderRadius: 14, overflow: "hidden", borderWidth: 2, borderColor: "transparent" },
  highlight: { borderColor: colors.amber, backgroundColor: colors.panel },
  scrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(10,16,28,0.78)" },
  arrow: { position: "absolute", right: 0, top: "42%", width: 0, height: 0,
    borderTopWidth: 9, borderBottomWidth: 9, borderRightWidth: 12,
    borderTopColor: "transparent", borderBottomColor: "transparent", borderRightColor: colors.amber },
  tooltip: { backgroundColor: colors.offWhite, borderRadius: 16, padding: 12, gap: 8, minHeight: 0 },
  sideTooltip: { width: "44%", maxWidth: 360, alignSelf: "stretch" },
  bottomTooltip: { flex: 1, minHeight: 0 },
  tooltipScroll: { flex: 1, minHeight: 0 },
  tooltipContent: { flexGrow: 1, justifyContent: "center" },
  copy: { gap: 8 },
  progress: { color: "#536358", fontSize: 13, fontWeight: "700" },
  title: { color: colors.navy, fontSize: 20, fontWeight: "800" },
  body: { color: "#344054", fontSize: 16, lineHeight: 22 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 4 },
  button: { minHeight: 48, minWidth: 48, paddingHorizontal: 8, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  primary: { backgroundColor: colors.coral, paddingHorizontal: 14 },
  pressed: { opacity: 0.65 },
  buttonText: { color: colors.navy, fontSize: 14, fontWeight: "700" },
});
