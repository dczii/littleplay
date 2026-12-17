import { useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { QuietLink } from "../components/TvButton";
import { colors, useLayout } from "../../theme/tokens";

type Props = {
  purpose?: string;
  mode: "create" | "unlock";
  onSubmit: (pin: string) => Promise<string | null>;
  onBack?: () => void;
  onRecover?: () => void;
};

const keypad = [["1", "2", "3"], ["4", "5", "6"], ["7", "8", "9"], ["", "0", "Delete"]];

export function SubscriptionPinScreen(props: Props) {
  return <PinEntry key={props.mode} {...props} />;
}

function PinEntry({purpose, mode, onSubmit, onBack, onRecover}: Props) {
  const { width, compact, s } = useLayout();
  const [pin, setPin] = useState("");
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const digits = useRef("");

  function updatePin(value: string) {
    digits.current = value;
    setPin(value);
  }

  async function press(key: string) {
    if (submitting.current) return;
    setError("");
    if (key === "Delete") {
      updatePin(digits.current.slice(0, -1));
      return;
    }
    const next = digits.current + key;
    updatePin(next);
    if (next.length < 4) return;
    updatePin("");
    if (mode === "create") {
      if (firstPin === null) {
        setFirstPin(next);
        return;
      }
      if (next !== firstPin) {
        setFirstPin(null);
        setError("The digits did not match. Choose your PIN again.");
        return;
      }
      setFirstPin(null);
    }
    submitting.current = true;
    setBusy(true);
    try {
      const message = await onSubmit(next);
      if (message) setError(message);
    } catch {
      setError("Could not save or check the PIN. Try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  const title = mode === "unlock" ? "Enter parent PIN" : firstPin ? "Confirm your PIN" : "Create a parent PIN";
  const subtitle = purpose ? `Enter four digits for ${purpose} on this device.` : mode === "unlock"
    ? "Enter four digits to open Parent Settings."
    : firstPin ? "Enter the same four digits again." : "Choose four digits for Parent Settings on this device.";
  const keySize = Math.max(44, s(108));
  return (
    <ScreenShell accessibilityLabel={title}>
      <ScrollView contentContainerStyle={[
        styles.content,
        { flexDirection: width < 560 ? "column" : "row", gap: compact ? 16 : s(70) },
      ]} keyboardShouldPersistTaps="handled">
        <View style={[styles.prompt, { gap: s(18) }]}>
          <ScreenHeader title={title} subtitle={subtitle} section="Parent setup" />
          <Text accessibilityLabel={`${pin.length} of 4 digits entered`}
            style={[styles.digits, { fontSize: Math.max(25, s(42)) }]}>
            {"● ".repeat(pin.length) + "○ ".repeat(4 - pin.length)}
          </Text>
          {error || busy ? (
            <Text accessibilityLiveRegion="polite" style={[styles.message, { fontSize: Math.max(14, s(22)) }]}>
              {error || "Checking PIN…"}
            </Text>
          ) : null}
          <View style={styles.links}>
            {onBack ? <QuietLink label="Back" onPress={onBack} /> : null}
            {mode === "unlock" && onRecover ? <QuietLink label="Forgot PIN?" onPress={onRecover} /> : null}
          </View>
        </View>
        <View style={{ gap: s(10) }}>
          {keypad.map((row) => (
            <View key={row[1]} style={[styles.row, { gap: s(10) }]}>
              {row.map((key) => key ? (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={key === "Delete" ? "Delete last digit" : key}
                  hasTVPreferredFocus={key === "1"}
                  onPress={() => { void press(key); }}
                  style={({ focused, pressed }) => [styles.key, {
                    width: keySize, height: Math.max(44, s(84)), borderRadius: s(14),
                    borderColor: focused || pressed ? colors.coral : colors.white20,
                  }]}
                >
                  <Text style={[styles.keyLabel, { fontSize: Math.max(14, s(key === "Delete" ? 22 : 32)) }]}>{key}</Text>
                </Pressable>
              ) : <View key="spacer" style={{ width: keySize }} />)}
            </View>
          ))}
        </View>
      </ScrollView>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, alignItems: "center", justifyContent: "center", paddingVertical: 8 },
  prompt: { flexShrink: 1, maxWidth: "100%" },
  digits: { color: colors.offWhite, fontWeight: "700" },
  message: { color: colors.amber },
  links: { flexDirection: "row", flexWrap: "wrap" },
  row: { flexDirection: "row" },
  key: { borderWidth: 2, backgroundColor: colors.panel2, alignItems: "center", justifyContent: "center" },
  keyLabel: { color: colors.offWhite, fontWeight: "700" },
});
