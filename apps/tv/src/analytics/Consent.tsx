import { useState, useRef, useEffect } from "react";
import { Modal, ScrollView, Text } from "react-native";
import { analytics, analyticsAvailable } from "./index";
import type { SqliteKv } from "../data/sqliteKv";
import { unlockParentPin } from "../subscriptions/pin";
import { SubscriptionPinScreen } from "../ui/screens/SubscriptionPinScreen";
import { ScreenHeader, ScreenShell } from "../ui/components/ScreenChrome";
import { QuietLink, TvButton } from "../ui/components/TvButton";
import { colors, useLayout } from "../theme/tokens";

export function AnalyticsConsent({ kv, pinOwner }: { kv: SqliteKv | null; pinOwner: string }) {
  const [page, setPage] = useState<"info" | "unlock" | null>(null);
  const [error, setError] = useState("");
  const { s } = useLayout();
  const ticket = useRef(0);
  useEffect(
    () => () => {
      ticket.current++;
    },
    [pinOwner],
  );
  if (!analyticsAvailable || !kv) return null;
  const close = () => {
    ticket.current++;
    setPage(null);
    setError("");
  };
  function save(allow: boolean) {
    if (analytics.consent(allow)) close();
    else {
      setPage("info");
      setError("Could not save this choice. Try again.");
    }
  }
  return (
    <>
      <QuietLink
        label={analytics.enabled ? "Usage sharing on" : "Usage sharing off"}
        onPress={() => setPage("info")}
      />
      {page && (
        <Modal visible onRequestClose={close}>
          {page === "info" ? (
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
                  onPress={() => {
                    if (analytics.enabled) save(false);
                    else setPage("unlock");
                  }}
                />
                {error && <Text style={{ color: colors.amber }}>{error}</Text>}
              </ScrollView>
            </ScreenShell>
          ) : (
            <SubscriptionPinScreen
              mode={page}
              purpose="usage sharing"
              onBack={close}
              onSubmit={async (pin) => {
                const attempt = ++ticket.current;
                const message = await unlockParentPin(kv, pinOwner, pin);
                if (!message && attempt === ticket.current) save(true);
                return message;
              }}
            />
          )}
        </Modal>
      )}
    </>
  );
}
