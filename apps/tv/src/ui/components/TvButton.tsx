import { forwardRef, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, type PressableProps } from "react-native";
import Animated from "react-native-reanimated";
import { colors, useLayout } from "../../theme/tokens";
import { usePressScale } from "../motion/usePressScale";

/** Muted text control used on Ready / Rest / Playing for Parent settings. */
export const QuietLink = forwardRef<
  ComponentRef<typeof Pressable>,
  {
    label: string;
    onPress: () => void;
    preferredFocus?: boolean;
    onFocus?: () => void;
    onBlur?: () => void;
  }
>(function QuietLink(
  { label, onPress, preferredFocus, onFocus, onBlur },
  ref,
) {
  const { s } = useLayout();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      onFocus={onFocus}
      onBlur={onBlur}
      {...(preferredFocus ? ({ hasTVPreferredFocus: true } as object) : {})}
      style={({ focused }) => [
        styles.link,
        {
          paddingVertical: s(10),
          paddingHorizontal: s(12),
          borderRadius: s(12),
        },
        focused && styles.linkFocused,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.linkLabel, { fontSize: s(20) }]}>{label}</Text>
    </Pressable>
  );
});

type Props = PressableProps & {
  label: string;
  variant?: "primary" | "secondary" | "destructive";
  stretch?: boolean;
  size?: "regular" | "large";
  minTouchSize?: number;
};

export function TvButton({
  label,
  variant = "primary",
  disabled,
  stretch,
  size = "regular",
  minTouchSize = 0,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const { s } = useLayout();
  const { animatedStyle, onPressIn: scaleIn, onPressOut: scaleOut } =
    usePressScale();
  const large = size === "large";
  const labelColor =
    variant === "destructive"
      ? colors.dangerText
      : variant === "primary"
        ? colors.navy
        : colors.offWhite;

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        scaleIn();
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scaleOut();
        onPressOut?.(e);
      }}
      style={({ focused, pressed }) => [
        styles.base,
        {
          minHeight: Math.max(minTouchSize, s(large ? 104 : 76)),
          minWidth: s(large ? 460 : 280),
          paddingVertical: s(18),
          paddingHorizontal: s(28),
          borderRadius: s(18),
        },
        large && styles.large,
        stretch && styles.stretch,
        variant === "primary" && styles.primary,
        variant === "secondary" && styles.secondary,
        variant === "destructive" && styles.destructive,
        (focused || pressed) && styles.focused,
        disabled && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {({ focused }) => (
        <Animated.View style={[styles.row, large && styles.rowCentered, { gap: s(16) }, animatedStyle]}>
          <Text
            style={[
              styles.label,
              { color: labelColor, fontSize: Math.max(minTouchSize ? 14 : 0, s(large ? 36 : 26)), flexShrink: 1 },
            ]}
            numberOfLines={1}
          >
            {label}
          </Text>
          {focused && !disabled ? (
            <Text
              style={[styles.pressOk, { color: labelColor, fontSize: s(large ? 24 : 18) }]}
            >
              Press OK
            </Text>
          ) : null}
        </Animated.View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: "flex-start",
    borderWidth: 4,
    borderColor: "transparent",
    justifyContent: "center",
  },
  large: { alignSelf: "stretch" },
  stretch: { alignSelf: "stretch", minWidth: 0 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  rowCentered: { justifyContent: "center" },
  primary: { backgroundColor: colors.coral },
  secondary: {
    backgroundColor: colors.panel2,
    borderColor: colors.white20,
    borderWidth: 1,
  },
  destructive: {
    backgroundColor: colors.danger,
    borderColor: colors.coral,
    borderWidth: 1,
  },
  focused: {
    borderColor: colors.coral,
    borderWidth: 4,
  },
  disabled: { opacity: 0.45 },
  label: {
    fontWeight: "700",
  },
  pressOk: {
    fontWeight: "600",
    flexShrink: 0,
  },
  link: {
    alignSelf: "flex-start",
    borderWidth: 2,
    borderColor: "transparent",
  },
  linkFocused: {
    borderColor: colors.coral,
  },
  linkLabel: {
    color: colors.muted,
    fontWeight: "600",
  },
});
