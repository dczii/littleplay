import { useRef } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { EASE_OUT } from "../../theme/motion";
import { colors } from "../../theme/tokens";

const RING_EASE_OUT = Easing.bezier(0.215, 0.61, 0.355, 1);
const LOGO_VIEW_BOX = "0 -11 1024 1024";

export function LaunchSplash({ animate, onFinished }: { animate: boolean; onFinished: () => void }) {
  const { width, height, fontScale } = useWindowDimensions();
  const cardWidth = Math.min(width, height * 16 / 9);
  const logoSize = cardWidth * 0.21;
  const started = useRef(false);
  const mark = useSharedValue(animate ? 0 : 1);
  const turn = useSharedValue(animate ? -90 : 0);
  const triangle = useSharedValue(animate ? 0 : 1);
  const wordmark = useSharedValue(animate ? 0 : 1);

  const markStyle = useAnimatedStyle(() => ({
    opacity: mark.get(),
    transform: [{ scale: 0.96 + 0.04 * mark.get() }],
  }));
  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${turn.get()}deg` }],
  }));
  const triangleStyle = useAnimatedStyle(() => ({
    opacity: triangle.get(),
    transform: [{ scale: 0.9 + 0.1 * triangle.get() }],
  }));
  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmark.get(),
    transform: [{ translateX: -cardWidth * 0.015 * (1 - wordmark.get()) }],
  }));

  function startOnLayout() {
    if (!animate || started.current) return;
    started.current = true;
    mark.set(withTiming(1, { duration: 240, easing: EASE_OUT }));
    triangle.set(withDelay(110, withTiming(1, { duration: 280, easing: EASE_OUT })));
    wordmark.set(withDelay(270, withTiming(1, { duration: 250, easing: EASE_OUT })));
    turn.set(withTiming(0, { duration: 900, easing: RING_EASE_OUT }, (finished) => {
      if (finished) scheduleOnRN(onFinished);
    }));
  }

  return (
    <View
      onLayout={startOnLayout}
      style={styles.screen}
      accessible
      accessibilityLabel="LittlePlay"
      accessibilityRole="progressbar"
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="launchGlow" cx="30%" cy="51%" rx="42%" ry="42%">
              <Stop offset="0" stopColor="#7EC9A0" stopOpacity={0.08} />
              <Stop offset="1" stopColor="#7EC9A0" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#launchGlow)" />
        </Svg>
      </View>
      <View style={[styles.lockup, { gap: cardWidth * 0.017 }]}>
        <Animated.View style={[{ width: logoSize, height: logoSize }, markStyle]}>
          <Animated.View style={[StyleSheet.absoluteFill, ringStyle]}>
            <Svg width="100%" height="100%" viewBox={LOGO_VIEW_BOX}>
              <Path fill="#4FB687" d="M505 138 A359 363 0 0 0 505 864 V811 A305 309 0 0 1 505 192 Z" />
              <Path fill="#F2AD36" d="M522 138 A359 363 0 0 1 522 864 V811 A305 309 0 0 0 522 192 Z" />
            </Svg>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, styles.triangle, triangleStyle]}>
            <Svg width="100%" height="100%" viewBox={LOGO_VIEW_BOX}>
              <Path fill="#FF6154" d="M412 366 C412 348 430 339 446 348 L660 478 C675 487 675 507 660 517 L446 654 C430 664 412 653 412 635 Z" />
            </Svg>
          </Animated.View>
        </Animated.View>
        <Animated.Text style={[
          styles.wordmark,
          { fontSize: cardWidth * 0.084, letterSpacing: -cardWidth * 0.0046 / fontScale },
          wordmarkStyle,
        ]} maxFontSizeMultiplier={1.4}>
          LittlePlay
        </Animated.Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.navy },
  lockup: { flexDirection: "row", alignItems: "center" },
  triangle: { transformOrigin: "48.5% 50%" },
  wordmark: { color: colors.offWhite, fontWeight: "700", includeFontPadding: false },
});
