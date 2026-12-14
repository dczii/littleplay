import { useState } from "react";
import { Text, View } from "react-native";
import { colors, useLayout } from "../../theme/tokens";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { TvButton } from "../components/TvButton";

export function UpdateScreen({ onUpdate, onLater }: {
  onUpdate: () => Promise<void>;
  onLater: () => void;
}) {
  const { s } = useLayout();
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
    <ScreenShell accessibilityLabel="Update available">
      <ScreenHeader section="Update" title="A new version is ready"
        subtitle="Update LittlePlay from Google Play. Your shows and timer settings stay as they are." />
      <View style={{ gap: s(16), paddingTop: s(28), alignItems: "flex-start" }}>
        <TvButton label="Update now" disabled={busy} onPress={() => void update()}
          {...({ hasTVPreferredFocus: true } as object)} />
        <TvButton label="Not now" variant="secondary" onPress={onLater} />
        {failed ? (
          <Text accessibilityLiveRegion="polite" style={{ color: colors.amber, fontSize: s(22) }}>
            Could not open Google Play. Check your connection and try again.
          </Text>
        ) : null}
      </View>
    </ScreenShell>
  );
}
