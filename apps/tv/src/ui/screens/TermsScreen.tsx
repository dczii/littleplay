import { useState } from "react";
import { Linking, ScrollView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { GOOGLE_PRIVACY_URL, YOUTUBE_TERMS_URL } from "../../compliance/terms";
import { colors, useLayout } from "../../theme/tokens";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { PolicyViewer, type PolicyKind } from "../components/PolicyViewer";
import { QuietLink, TvButton } from "../components/TvButton";

export function TermsScreen({ onAccept }: { onAccept: () => boolean }) {
  const { s } = useLayout();
  const [error, setError] = useState("");
  const [policy, setPolicy] = useState<PolicyKind | null>(null);
  const open = (url: string) => {
    setError("");
    void Linking.openURL(url).catch(() => setError("Could not open the link. Please review the policy on another device."));
  };
  return (
    <ScreenShell accessibilityLabel="Parent consent">
      <StatusBar hidden />
      <ScrollView contentContainerStyle={{ gap: s(16), paddingBottom: s(20) }}>
        <ScreenHeader section="For parents and guardians" title="Before you begin" />
        <Text style={{ color: colors.offWhite, fontSize: s(24) }}>
          LittlePlay uses YouTube to play videos and playlists you choose. YouTube may process device,
          network and playback data and display ads. The timer works only inside LittlePlay.
          YouTube player controls and links remain available, so supervise children while they watch.
        </Text>
        <Text style={{ color: colors.muted, fontSize: s(20) }}>
          Usage sharing is optional and stays off unless you turn it on in Parent settings. Paid routines are disabled. Optional Google sign-in can
          back up settings. Please read and agree to the policies before using LittlePlay.
        </Text>
        <View style={{ gap: s(4) }}>
          <QuietLink label="LittlePlay Privacy Policy" onPress={() => setPolicy("privacy")} />
          <QuietLink label="LittlePlay Terms of Use" onPress={() => setPolicy("terms")} />
          <QuietLink label="YouTube Terms of Service" onPress={() => open(YOUTUBE_TERMS_URL)} />
          <QuietLink label="Google Privacy Policy" onPress={() => open(GOOGLE_PRIVACY_URL)} />
        </View>
        <Text style={{ color: colors.offWhite, fontSize: s(20) }}>
          By agreeing, I confirm I am a parent or guardian, accept the LittlePlay privacy policy
          and terms, and agree to be bound by the YouTube Terms of Service.
        </Text>
        <TvButton label="I agree — continue" onPress={() => {
          if (!onAccept()) setError("Could not save your choice. Please try again.");
        }} />
        {error ? <Text accessibilityRole="alert" style={{ color: colors.amber, fontSize: s(20) }}>{error}</Text> : null}
      </ScrollView>
      <PolicyViewer kind={policy} onClose={() => setPolicy(null)} />
    </ScreenShell>
  );
}
