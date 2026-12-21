import { useState } from "react";
import { Modal, ScrollView, Text } from "react-native";
import { analytics, analyticsAvailable } from "./index";
import type { SqliteKv } from "../data/sqliteKv";
import { ScreenHeader, ScreenShell } from "../ui/components/ScreenChrome";
import { QuietLink, TvButton } from "../ui/components/TvButton";
import { colors, useLayout } from "../theme/tokens";

export function AnalyticsConsent({ kv }: { kv: SqliteKv | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const { s } = useLayout();
  if (!analyticsAvailable || !kv) return null;
  const close = () => {
    setOpen(false);
    setError("");
  };
  function save(allow: boolean) {
    if (analytics.consent(allow)) close();
    else setError("Could not save this choice. Try again.");
  }
  return (
    <>
      <QuietLink
        label={analytics.enabled ? "Usage sharing on" : "Usage sharing off"}
        onPress={() => setOpen(true)}
      />
      {open && (
        <Modal visible onRequestClose={close}>
          <ScreenShell accessibilityLabel="Usage sharing">
            <ScrollView contentContainerStyle={{ gap: s(20) }}>
              <ScreenHeader section="Parents" title="Share usage counts?" />
              <Text style={{ color: colors.offWhite, fontSize: s(22) }}>
                Help improve LittlePlay. This device sends daily counts of button actions, including which built-in shows are selected,
                categories added, timer settings and foreground timer use (including pauses and child use).
                Supabase keeps totals for 90 days. We exclude custom titles, links, video IDs, account IDs
                and playback history. Sharing is optional. Turning it off clears unsent counts.
                Combined totals cannot be removed individually.
              </Text>
              <TvButton label="Back" variant="secondary" onPress={close} />
              <TvButton
                label={analytics.enabled ? "Stop sharing" : "Allow sharing"}
                onPress={() => save(!analytics.enabled)}
              />
              {error && <Text style={{ color: colors.amber }}>{error}</Text>}
            </ScrollView>
          </ScreenShell>
        </Modal>
      )}
    </>
  );
}
