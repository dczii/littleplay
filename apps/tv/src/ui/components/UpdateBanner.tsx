import { useState } from "react";
import { StyleSheet, Text, TVFocusGuideView, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { duration, EASE_OUT } from "../../theme/motion";
import { colors, useLayout } from "../../theme/tokens";
import { TvButton } from "./TvButton";

/** Full-width banner over the current screen. It holds focus until answered. */
export function UpdateBanner({ onUpdate, onLater }: {
  onUpdate: () => Promise<void>;
  onLater: () => void;
}) {
  const { s, safeX, safeY } = useLayout();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function update() {
    setBusy(true);
    setFailed(false);
    try {
      await onUpdate();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Animated.View
        style={styles.dim}
        entering={reduced ? undefined : FadeIn.duration(duration.screen).easing(EASE_OUT)}
        exiting={reduced ? undefined : FadeOut.duration(duration.fast).easing(EASE_OUT)}
      />
      <Animated.View
        entering={reduced ? undefined : SlideInDown.duration(duration.screen).easing(EASE_OUT)}
        exiting={reduced ? undefined : SlideOutDown.duration(duration.fast).easing(EASE_OUT)}
        style={[styles.banner, {
          paddingTop: s(48),
          paddingBottom: Math.max(s(48), safeY) + insets.bottom,
          // Equal sides keep it centered when a camera cutout insets only one.
          paddingHorizontal: safeX + Math.max(insets.left, insets.right),
          gap: s(16),
        }]}
      >
        <Text accessibilityRole="header" style={[styles.title, { fontSize: s(64), lineHeight: s(76) }]}>
          A new version is ready
        </Text>
        <Text style={[styles.body, { fontSize: s(34), lineHeight: s(46) }]}>
          Update LittlePlay from Google Play. Your shows and timer settings stay as they are.
        </Text>
        <TVFocusGuideView trapFocusUp trapFocusDown trapFocusLeft trapFocusRight
          style={[styles.actions, { gap: s(28), paddingTop: s(20) }]}>
          <TvButton size="large" label="Update now" disabled={busy} onPress={() => void update()}
            {...({ hasTVPreferredFocus: true } as object)} />
          <TvButton size="large" label="Not now" variant="secondary" onPress={onLater} />
        </TVFocusGuideView>
        {failed ? (
          <Text accessibilityLiveRegion="polite" style={[styles.error, { fontSize: s(28) }]}>
            Could not open Google Play. Check your connection and try again.
          </Text>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, justifyContent: "flex-end" },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  banner: {
    // Full-width text: some phones mismeasure bold text and drop the last word.
    alignItems: "stretch",
    backgroundColor: colors.panel2,
    borderTopWidth: 1,
    borderTopColor: colors.white20,
  },
  title: { color: colors.offWhite, fontWeight: "800", textAlign: "center" },
  body: { color: colors.muted, textAlign: "center" },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  error: { color: colors.amber, textAlign: "center" },
});
