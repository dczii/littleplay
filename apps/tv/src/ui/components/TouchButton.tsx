import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "../../theme/tokens";

/** Phone and tablet button: 48dp target, ripple, and a visible keyboard focus ring. */
export function TouchButton({ label, text = label, primary, disabled, role = "button", onPress }: {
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
        styles.button, primary && styles.primary, focused && styles.focused,
        disabled && styles.disabled, pressed && styles.pressed,
      ]}>
      {/* Single glyphs such as − and + read larger than words. */}
      <Text style={[styles.buttonText, text.length === 1 && styles.stepText,
        primary && styles.primaryText]}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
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
});
