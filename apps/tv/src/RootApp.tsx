import { useCallback, useEffect, useMemo, useState } from "react";
import { analytics, analyticsAvailable } from "./analytics";
import { AnalyticsConsent } from "./analytics/Consent";
import { StatusBar } from "expo-status-bar";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { moveTaskToBack } from "youtube-player";
import { useAppSession, type SessionApi } from "./app/session";
import { usePlayerSession } from "./player/PlayerSession";
import { usePlaybackController } from "./player/usePlaybackController";
import { TourScreen } from "./ui/screens/TourScreen";
import { touchTourEnabled } from "./ui/tour/touchTourConfig";
import { moveSetupTour } from "./ui/tour/setupTour";
import { TimerSetupScreen } from "./ui/screens/TimerSetupScreen";
import {
  PlayingShell,
  ReadyScreen,
  RestScreen,
} from "./ui/screens/PhaseScreens";
import { ParentSettingsScreen } from "./ui/screens/ParentSettingsScreen";
import { ChooseContentScreen } from "./ui/screens/ChooseContentScreen";
import { colors } from "./theme/tokens";
import { ScreenShell } from "./ui/components/ScreenChrome";
import { subscriptionsEnabled } from "./subscriptions/config";
import { filterPresetEntries } from "./subscriptions/catalog";
import { useAppUpdate } from "./update/useAppUpdate";
import { UpdateBanner } from "./ui/components/UpdateBanner";
import { useParentFlow } from "./subscriptions/useParentFlow";
import { ScreenFade } from "./ui/motion/ScreenFade";
import { SubscriptionPinScreen } from "./ui/screens/SubscriptionPinScreen";
import { hasParentPin, LOCAL_PARENT_PIN_OWNER, setParentPin } from "./subscriptions/pin";
import { TermsScreen } from "./ui/screens/TermsScreen";
import { LaunchSplash } from "./ui/screens/LaunchSplash";

export default function RootApp() {
  const session = useAppSession();
  const [, setPinReady] = useState(false);
  if (session.bootError) {
    return <ScreenShell><Text style={styles.error}>Storage unavailable</Text><Text style={styles.body}>{session.bootError}</Text></ScreenShell>;
  }
  if (!session.snapshot) return <ScreenShell><Text style={styles.body}>Loading…</Text></ScreenShell>;
  if (!session.termsAccepted) return <TermsScreen onAccept={session.acceptTerms} />;
  const kv = session.kv;
  if (kv && !hasParentPin(kv, LOCAL_PARENT_PIN_OWNER)) {
    return <SubscriptionPinScreen mode="create" purpose="parent settings and account access" onSubmit={async (pin) => {
      const error = await setParentPin(kv, LOCAL_PARENT_PIN_OWNER, pin);
      if (!error) setPinReady(true);
      return error;
    }} />;
  }
  return <AcceptedApp session={session} />;
}

function AcceptedApp({ session }: { session: SessionApi }) {
  const reducedMotion = useReducedMotion();
  const parent = useParentFlow(session);
  const [launchFinished, setLaunchFinished] = useState(reducedMotion);
  const finishLaunch = useCallback(() => setLaunchFinished(true), []);
  const showingLaunch = !session.bootError &&
    (!session.snapshot || !launchFinished || parent.loading);
  const entries = useMemo(() => parent.catalogOnly
    ? parent.catalogAvailable ? filterPresetEntries(session.allowlistEntries) : []
    : session.allowlistEntries, [parent.catalogAvailable, parent.catalogOnly, session.allowlistEntries]);
  const player = usePlayerSession();
  const playback = usePlaybackController({
    phase: session.snapshot?.phase,
    kv: session.kv,
    entries,
    player,
    confirmWatching: session.confirmWatching,
  });

  const { bindPhonePlayback, closeContent, closeSettings, contentRoute, showSettings, dismissTour } = session;
  const { currentChannelId, tuneChannel } = playback;
  const { back, canBack } = parent;
  const phase = session.snapshot?.phase;
  // Only between shows and outside settings, so it never interrupts a child or a parent.
  const { dismiss: dismissUpdate, ...update } = useAppUpdate();
  const showingTour = session.wizardStep === "tour" && !parent.panel;
  const [tourStep, setTourStep] = useState(0);
  const showingTouchTour = showingTour && touchTourEnabled;
  const moveTouchTour = useCallback((direction: -1 | 1) => {
    const next = moveSetupTour(tourStep, direction);
    if (next === null) dismissTour();
    else setTourStep(next);
  }, [tourStep, dismissTour]);
  const showUpdate = !showingTour && update.available && (phase === "Setup" || phase === "AwaitingConfirmation") &&
    !parent.panel && !contentRoute && !showSettings;

  useEffect(() => {
    bindPhonePlayback({ currentId: currentChannelId, tune: tuneChannel });
  }, [bindPhonePlayback, currentChannelId, tuneChannel]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (showingLaunch) return false;
      if (showingTouchTour) {
        moveTouchTour(-1);
        return true;
      }
      if (showingTour) {
        if (tourStep === 0) return false;
        setTourStep(tourStep - 1);
        return true;
      }
      if (showUpdate) {
        dismissUpdate();
        return true;
      }
      if (canBack) {
        back();
        return true;
      }
      if (contentRoute) {
        closeContent();
        return true;
      }
      if (showSettings) {
        closeSettings();
        return true;
      }
      if (phase === "Playing") {
        void player.exitFullscreen().then((closed) => {
          if (!closed) {
            analytics.action("player.exit");
            moveTaskToBack();
          }
        });
        return true;
      }
      return phase === "Resting" || phase === "AwaitingConfirmation";
    });
    return () => sub.remove();
  }, [showingLaunch, showingTour, showingTouchTour, moveTouchTour, tourStep, showUpdate, dismissUpdate, canBack, back, contentRoute, closeContent, showSettings, closeSettings, phase, player.exitFullscreen]);

  if (session.bootError) {
    return (
      <ScreenShell>
        <StatusBar hidden />
        <Text style={styles.error}>Storage unavailable</Text>
        <Text style={styles.body}>{session.bootError}</Text>
      </ScreenShell>
    );
  }

  if (!session.snapshot || showingLaunch) {
    return (
      <>
        <StatusBar hidden />
        <LaunchSplash animate={!launchFinished} onFinished={finishLaunch} />
      </>
    );
  }

  const mustChoose = parent.catalogOnly && parent.catalogAvailable && !session.showSettings &&
    session.snapshot.phase === "AwaitingConfirmation" && entries.length === 0;
  const showChoose = session.contentRoute === "choose" || mustChoose;
  const sharing = analyticsAvailable ? (
    <AnalyticsConsent kv={session.kv} pinOwner={parent.analyticsPinOwner ?? LOCAL_PARENT_PIN_OWNER} />
  ) : null;
  const settings = (
    <ParentSettingsScreen
      sharing={sharing}
      snapshot={parent.catalogOnly && session.basicPolicy
        ? { ...session.snapshot, policy: session.basicPolicy }
        : session.snapshot}
      allowlistCount={entries.length}
      onChangePolicy={session.changePolicy}
      onResetCycle={session.resetCycle}
      onManageContent={session.openChoose}
      onClose={session.closeSettings}
      phoneUrl={session.phoneUrl}
      phoneLinkOffline={session.phoneLinkOffline}
      onAccount={parent.openAccount}
      accountLabel={subscriptionsEnabled ? "Account & plan" : parent.backupLabel}
      onRoutines={parent.openRoutines}
      catalogOnly={parent.catalogOnly}
    />
  );
  const choose = showChoose && session.allowlistRepo ? (
    <ChooseContentScreen
      key={`${parent.catalogOnly ? "enrolled" : "legacy"}-${parent.catalogAvailable}`}
      allowlist={session.allowlistRepo}
      mode={mustChoose ? "wizard" : "manage"}
      onSaved={session.onPlaylistsUpdated}
      onBack={mustChoose ? undefined : session.closeContent}
      catalogOnly={parent.catalogOnly}
      catalogAvailable={parent.catalogAvailable}
    />
  ) : null;

  let screenKey = "boot";
  let screen = (
    <ScreenShell>
      <Text style={styles.body}>Unexpected phase</Text>
    </ScreenShell>
  );

  if (parent.panel) {
    screenKey = parent.panelKey ?? "parent";
    screen = parent.panel;
  } else if (choose) {
    screenKey = "content-choose";
    screen = choose;
  } else if (session.showSettings) {
    screenKey = "settings";
    screen = settings;
  } else if (showingTour && !showingTouchTour) {
    screenKey = "wizard-tour";
    screen = (
      <TourScreen
        step={tourStep}
        onStep={setTourStep}
        onDismiss={session.dismissTour}
        catalogOnly={parent.catalogOnly}
      />
    );
  } else if (session.wizardStep === "timerSetup" || showingTouchTour) {
    screenKey = "wizard-timer";
    screen = (
      <TimerSetupScreen
        sharing={sharing}
        onSave={(watchMin, restMin) => {
          const error = session.completeSetup(watchMin, restMin);
          if (!error && showingTouchTour) session.dismissTour();
          return error;
        }}
        tour={showingTouchTour ? {
          step: tourStep,
          onPrevious: () => moveTouchTour(-1),
          onNext: () => moveTouchTour(1),
          onSkip: session.dismissTour,
        } : undefined}
        catalogOnly={parent.catalogOnly}
        phoneUrl={session.phoneUrl}
        phoneLinkOffline={session.phoneLinkOffline}
      />
    );
  } else if (session.snapshot.phase === "AwaitingConfirmation") {
    screenKey = "phase-ready";
    screen = (
      <ReadyScreen
        snapshot={session.snapshot}
        allowlistEmpty={entries.length === 0}
        trialEnded={parent.catalogOnly && !parent.catalogAvailable}
        catalogOnly={parent.catalogOnly}
        continueBusy={playback.ui.continueBusy}
        noPlayable={playback.ui.noPlayableOnConfirm}
        continueError={playback.ui.continueError}
        nextTitle={entries[0]?.title ?? null}
        nextThumbnailUrl={entries[0]?.thumbnailUrl ?? null}
        onContinue={() => {
          analytics.action("ready.continue");
          void playback.continueWatching();
        }}
        onOpenSettings={parent.openSettings}
        onManageContent={parent.openManageContent}
      />
    );
  } else if (session.snapshot.phase === "Resting") {
    screenKey = "phase-rest";
    screen = (
      <RestScreen
        snapshot={session.snapshot}
        onOpenSettings={parent.openSettings}
      />
    );
  } else if (session.snapshot.phase === "Playing") {
    screenKey = "phase-playing";
    screen = (
      <View style={styles.playingStage}>
        <PlayingShell
          snapshot={session.snapshot}
          player={player}
          videoId={playback.ui.videoId}
          videoTitle={playback.ui.videoTitle}
          noPlayableSlate={playback.ui.noPlayableSlate}
          showInfo={playback.ui.showInfo}
          channels={playback.ui.channels}
          channelEntryId={playback.ui.channelEntryId}
          resumeSeconds={playback.ui.resumeSeconds}
          onTuneChannel={(entryId, direction) => {
            if (direction) analytics.action(direction === 1 ? "player.next" : "player.previous");
            else analytics.selectChannel(entryId);
            void playback.tuneChannel(entryId);
          }}
          onOpenSettings={() => {
            void (async () => {
              await player.pause();
              playback.holdPosition(await player.currentTime());
              parent.openSettings();
            })();
          }}
          settingsOpen={false}
          onHoldPosition={playback.holdPosition}
          onNextVideo={playback.nextVideo}
        />

      </View>
    );
  }

  return (
    <>
      <StatusBar hidden />
      <View style={styles.root} importantForAccessibility={showUpdate ? "no-hide-descendants" : "auto"}>
        {screenKey === "phase-playing" ? screen : <ScreenFade screenKey={screenKey}>{screen}</ScreenFade>}
      </View>
      {showUpdate ? <UpdateBanner onUpdate={update.start} onLater={dismissUpdate} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  playingStage: { flex: 1 },
  settingsCover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  body: { color: colors.offWhite, fontSize: 28 },
  error: {
    color: colors.amber,
    fontSize: 36,
    fontWeight: "700",
    marginBottom: 16,
  },
});
