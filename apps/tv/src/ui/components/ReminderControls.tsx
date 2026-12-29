import { StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import type { ReminderControls as Controls } from "../../reminders/useReminders";
import { TouchButton } from "./TouchButton";

export function ReminderInvitation({ reminders }: { reminders: Controls }) {
  if (!reminders.showInvite) return null;
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.heading}>Reminders for parents</Text>
      <Text style={styles.detail}>Get a quiet reminder after a few days away.</Text>
      <View style={styles.actions}>
        <TouchButton label={reminders.busy ? "Turning on…" : "Turn on reminders"} disabled={reminders.busy} onPress={reminders.enable} />
        <TouchButton label="Not now" disabled={reminders.busy} onPress={reminders.dismiss} />
      </View>
      {reminders.error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{reminders.error}</Text> : null}
    </View>
  );
}

export function ReminderSettings({ reminders }: { reminders: Controls }) {
  if (!reminders.available) return null;
  const blocked = !reminders.allowed && (reminders.asked || reminders.enabled);
  return (
    <View style={styles.settings}>
      <Text accessibilityRole="header" style={styles.heading}>Reminders</Text>
      <Text style={styles.detail}>
        {reminders.enabled && reminders.allowed ? "On" : blocked ? "Notifications blocked" : "Off"}
        {" · Quiet reminders after 3 and 10 days away."}
      </Text>
      {reminders.enabled ? (
        <TouchButton label="Turn off reminders" disabled={reminders.busy} onPress={reminders.disable} />
      ) : (
        <TouchButton label={reminders.busy ? "Turning on…" : "Turn on reminders"} disabled={reminders.busy} onPress={reminders.enable} />
      )}
      {blocked ? <TouchButton label="Open Android settings" onPress={reminders.openSettings} /> : null}
      {reminders.error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{reminders.error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.panel, borderRadius: 14, borderWidth: 1,
    borderColor: colors.white10, padding: 12, gap: 6, alignSelf: "stretch" },
  settings: { gap: 8, borderTopWidth: 1, borderTopColor: colors.white10, paddingTop: 12 },
  heading: { color: colors.offWhite, fontSize: 16, fontWeight: "700" },
  detail: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  error: { color: colors.amber, fontSize: 14 },
});
