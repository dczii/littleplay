import { useEffect, useRef } from "react";
import {
  AppState,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type AppStateStatus,
} from "react-native";
import Animated, {
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, {
  Circle,
} from "react-native-svg";
import { type TimerSnapshot } from "@littleplay/core";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { YoutubePlayerView } from "youtube-player";
import { QuietLink, TvButton } from "../components/TvButton";
import { usePressScale } from "../motion/usePressScale";
import { BrandRow, ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";
import {
  EASE_LINEAR,
} from "../../theme/motion";
import type { PlayerSessionApi } from "../../player/PlayerSession";
import {
  formatChannelNumber,
  type PlaybackChannel,
} from "../../player/channels";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type ReadyProps = {
  snapshot: TimerSnapshot;
  onContinue: () => void;
  onOpenSettings: () => void;
  onManageContent: () => void;
  allowlistEmpty?: boolean;
  /** Subscription access ended, so built-in shows are hidden. */
  trialEnded?: boolean;
  catalogOnly?: boolean;
  continueBusy?: boolean;
  noPlayable?: boolean;
  continueError?: string | null;
  nextTitle?: string | null;
  nextThumbnailUrl?: string | null;
};

/** Why Continue cannot run yet; null when it can. */
type ReadyBlock = "videos" | "plan" | "playable" | null;

function readyCopy(block: ReadyBlock, touch: boolean, catalogOnly: boolean) {
  switch (block) {
    case "videos":
      return {
        title: "Nothing to watch yet.",
        sub: catalogOnly
          ? "Add built-in shows in Manage playlists to start watching."
          : touch
            ? "Add built-in shows or search YouTube in Manage playlists."
            : "Add built-in shows in Manage playlists, or scan the code in Parent settings to add YouTube links.",
        action: "Add videos",
      };
    case "plan":
      return {
        title: "Your free trial has ended.",
        sub: "A parent can choose a plan in Parent settings to keep watching.",
        action: "Parent settings",
      };
    case "playable":
      return {
        title: "Nothing can play right now.",
        sub: "None of your videos can play on this device. Try other shows in Manage playlists.",
        action: "Manage playlists",
      };
    default:
      return {
        title: "Ready when you are.",
        sub: "Your timer starts only after you continue.",
        action: "Continue watching",
      };
  }
}

/** Stands in for the up-next poster when there is nothing to play. Tappable on touch only. */
function EmptyNextCard({
  title,
  sub,
  onPress,
}: {
  title: string;
  sub: string;
  onPress?: () => void;
}) {
  const { s, compact } = useLayout();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const ring = s(compact ? 72 : 96);
  const card = (
    <Animated.View
      style={[
        styles.nextCard,
        compact && styles.nextCardCompact,
        onPress && styles.emptyFill,
        { borderRadius: s(42), padding: s(32), gap: s(14) },
        animatedStyle,
      ]}
    >
      <View
        style={[
          styles.nextArt,
          styles.emptyArt,
          { borderRadius: s(26), minHeight: s(220) },
        ]}
      >
        <View
          style={[
            styles.emptyRing,
            { width: ring, height: ring, borderRadius: ring / 2, borderWidth: s(4) },
          ]}
        >
          <Text style={[styles.emptyPlus, { fontSize: ring * 0.56, lineHeight: ring * 0.66 }]}>
            +
          </Text>
        </View>
      </View>
      <Text style={[styles.nextTitle, { fontSize: s(32) }]} numberOfLines={2}>
        {title}
      </Text>
      <Text style={[styles.nextSub, { fontSize: s(20) }]}>{sub}</Text>
    </Animated.View>
  );
  if (!onPress) return card;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={sub}
      style={[styles.emptyPress, compact && styles.nextCardCompact]}
    >
      {card}
    </Pressable>
  );
}

function posterUrl(url: string): string {
  return url.replace("/hqdefault.jpg", "/mqdefault.jpg");
}

function minutesLabel(n: number): string {
  return `${n} minute${n === 1 ? "" : "s"}`;
}

function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** 5…1 while the watch window is in its last five seconds, otherwise null. */
function endingCountdown(remainingMs: number): number | null {
  if (remainingMs <= 0 || remainingMs > 5_000) return null;
  return Math.ceil(remainingMs / 1000);
}

export function ReadyScreen({
  snapshot,
  onContinue,
  onOpenSettings,
  onManageContent,
  allowlistEmpty = false,
  trialEnded = false,
  catalogOnly = false,
  continueBusy = false,
  noPlayable = false,
  continueError = null,
  nextTitle = null,
  nextThumbnailUrl = null,
}: ReadyProps) {
  const { s, compact } = useLayout();
  const touch = !Platform.isTV;
  const watchMin = Math.round(snapshot.policy.watchDurationMs / 60_000);
  // Never leave a dead button: each blocked state gets the one action that unblocks it.
  const block: ReadyBlock = allowlistEmpty
    ? trialEnded ? "plan" : "videos"
    : noPlayable ? "playable" : null;
  const copy = readyCopy(block, touch, catalogOnly);
  const fix = block === "plan" ? onOpenSettings : onManageContent;
  const readyColumns = (
    <>
        <View style={[styles.readyCopy, { gap: s(20) }]}>
          <Text
            style={[styles.readyTitle, { fontSize: s(64), lineHeight: s(74) }]}
          >
            {copy.title}
          </Text>
          <Text style={[styles.readySub, { fontSize: s(26), lineHeight: s(34) }]}>
            {copy.sub}
          </Text>
          {block ? null : (
            <View
              style={[
                styles.availCard,
                {
                  borderRadius: s(26),
                  paddingVertical: s(24),
                  paddingHorizontal: s(28),
                  gap: s(16),
                },
              ]}
            >
              <Text style={[styles.availIcon, { fontSize: s(40) }]}>⏱</Text>
              <View>
                <Text style={[styles.availTime, { fontSize: s(40) }]}>
                  {minutesLabel(watchMin)}
                </Text>
                <Text style={[styles.availLabel, { fontSize: s(20) }]}>
                  available to watch
                </Text>
              </View>
            </View>
          )}
          {continueError && !block ? (
            <Text style={[styles.warn, { fontSize: s(22) }]}>{continueError}</Text>
          ) : null}
          <TvButton
            label={!block && continueBusy ? "Checking…" : copy.action}
            disabled={!block && continueBusy}
            onPress={block ? fix : onContinue}
            {...({ hasTVPreferredFocus: true } as object)}
          />
          {block === "plan" ? null : (
            <QuietLink label="Parent settings" onPress={onOpenSettings} />
          )}
        </View>
        {block === "videos" || block === "plan" ? (
          <EmptyNextCard
            title={block === "plan" ? "No shows available" : "No videos yet"}
            sub={block === "plan" ? "Choose a plan to bring them back." : "Shows you add will play here."}
            onPress={touch ? fix : undefined}
          />
        ) : (
        <View
          style={[
            styles.nextCard,
            compact && styles.nextCardCompact,
            {
              borderRadius: s(42),
              padding: s(32),
              gap: s(14),
            },
          ]}
        >
          <View
            style={[
              styles.nextArt,
              { borderRadius: s(26), minHeight: s(220) },
            ]}
          >
            {nextThumbnailUrl ? (
              <Image
                source={{ uri: posterUrl(nextThumbnailUrl) }}
                style={styles.nextThumb}
                resizeMode="cover"
              />
            ) : (
              <Text style={{ fontSize: s(64), color: colors.offWhite }}>▶</Text>
            )}
          </View>
          <Text style={[styles.nextTitle, { fontSize: s(32) }]} numberOfLines={2}>
            {nextTitle ?? "Your playlists"}
          </Text>
          <Text style={[styles.nextSub, { fontSize: s(20) }]}>
            {block === "playable" ? "Can't play on this device" : "Up next from your selected playlists"}
          </Text>
        </View>
        )}
    </>
  );

  return (
    <ScreenShell accessibilityLabel="Continue watching" atmosphere="ready">
      <BrandRow />
      {compact ? (
        <ScrollView
          style={styles.readyScroll}
          contentContainerStyle={[
            styles.readyBody,
            styles.readyBodyCompact,
            { gap: s(20), flexGrow: 1 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {readyColumns}
        </ScrollView>
      ) : (
        <View style={[styles.readyBody, { gap: s(40) }]}>{readyColumns}</View>
      )}
    </ScreenShell>
  );
}

function RestProgressRing({
  size,
  stroke,
  fraction,
}: {
  size: number;
  stroke: number;
  fraction: number;
}) {
  const reduced = useReducedMotion();
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useSharedValue(fraction);

  useEffect(() => {
    if (reduced) {
      progress.set(fraction);
      return;
    }
    progress.set(
      withTiming(fraction, { duration: 900, easing: EASE_LINEAR }),
    );
  }, [fraction, progress, reduced]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - progress.get()),
  }));

  return (
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={colors.panel2}
        strokeWidth={stroke}
        fill="none"
      />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={colors.green}
        strokeWidth={stroke}
        fill="none"
        strokeDasharray={`${circumference} ${circumference}`}
        animatedProps={animatedProps}
        strokeLinecap="round"
        rotation="-90"
        origin={`${size / 2}, ${size / 2}`}
      />
    </Svg>
  );
}

export function RestScreen({
  snapshot,
  onOpenSettings,
}: {
  snapshot: TimerSnapshot;
  onOpenSettings: () => void;
}) {
  const { s } = useLayout();
  const fraction = Math.max(
    0,
    Math.min(1, snapshot.remainingMs / snapshot.policy.restDurationMs),
  );
  const ring = Math.min(s(360), 240);
  const stroke = s(14);

  return (
    <ScreenShell accessibilityLabel="Rest timer">
      <ScreenHeader
        section="Rest window"
        title="Time for a break"
        subtitle="The player is off. Step away, stretch, or find something fun to do."
      />
      <View style={[styles.restCenter, { gap: s(14) }]}>
        <View style={[styles.ringWrap, { width: ring, height: ring }]}>
          <RestProgressRing size={ring} stroke={stroke} fraction={fraction} />
          <Text style={[styles.countdown, { fontSize: s(64) }]}>
            {formatRemaining(snapshot.remainingMs)}
          </Text>
          <Text style={[styles.breakLabel, { fontSize: s(16) }]}>
            BREAK REMAINING
          </Text>
        </View>
        <Text style={[styles.restNote, { fontSize: s(22) }]}>
          Nothing will play until the break ends.
        </Text>
        <Text style={[styles.restNoteMuted, { fontSize: s(18) }]}>
          When it reaches zero, you’ll still choose when to continue.
        </Text>
      </View>
      <View style={styles.restFooter}>
        <QuietLink
          label="Parent settings"
          onPress={onOpenSettings}
          preferredFocus
        />
      </View>
    </ScreenShell>
  );
}

type PlayingProps = {
  snapshot: TimerSnapshot;
  player: PlayerSessionApi;
  videoId: string | null;
  videoTitle: string | null;
  noPlayableSlate: boolean;
  showInfo: boolean;
  channels: readonly PlaybackChannel[];
  channelEntryId: string | null;
  resumeSeconds: number;
  onTuneChannel: (entryId: string, direction?: -1 | 1) => void;
  onOpenSettings: () => void;
  settingsOpen: boolean;
  onHoldPosition: (seconds: number) => void;
  onNextVideo: () => Promise<void>;
};

function TransportButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { s } = useLayout();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.transportHit, disabled && styles.transportDisabled]}
    >
      <Animated.View
        style={[
          styles.transportInner,
          {
            borderRadius: s(12),
            paddingVertical: s(10),
            paddingHorizontal: s(16),
          },
          animatedStyle,
        ]}
      >
        <Text style={[styles.transportLabel, { fontSize: s(18) }]}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

function ChannelChip({
  number,
  title,
  selected,
  onPress,
}: {
  number: string;
  title: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { s } = useLayout();
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Channel ${number}, ${title}`}
    >
      <Animated.View
        style={[
          styles.channelChip,
          selected && styles.channelChipOn,
          {
            borderRadius: s(12),
            paddingVertical: s(8),
            paddingHorizontal: s(12),
            gap: s(8),
            maxWidth: s(220),
          },
          animatedStyle,
        ]}
      >
        <Text
          style={[
            styles.channelChipNum,
            selected && styles.channelChipNumOn,
            { fontSize: s(16) },
          ]}
        >
          {number}
        </Text>
        <Text
          numberOfLines={1}
          style={[
            styles.channelChipTitle,
            selected && styles.channelChipTitleOn,
            { fontSize: s(16) },
          ]}
        >
          {title}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function PlayingShell({
  snapshot, player, videoId, videoTitle, noPlayableSlate, channels,
  channelEntryId, resumeSeconds, onTuneChannel, onOpenSettings, onNextVideo,
}: PlayingProps) {
  const { s, width, height, safeY } = useLayout();
  const insets = useSafeAreaInsets();
  const loadedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!player.attached || !videoId) {
      loadedRef.current = null;
      return;
    }
    if (loadedRef.current === videoId) return;
    loadedRef.current = videoId;
    void player.loadVideo(videoId, resumeSeconds);
  }, [player, player.attached, videoId, resumeSeconds]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (next === "active") void player.onHostResume();
      else void player.onHostPause();
    });
    return () => sub.remove();
  }, [player]);

  const activeChannel = channels.find((channel) => channel.entryId === channelEntryId);
  const channelLabel = activeChannel ? formatChannelNumber(activeChannel.number) : null;
  // Keep the timer and channel controls outside the YouTube viewport.
  // Scroll on small screens rather than reducing the player below 200x200.
  const glassWidth = Math.max(200, Math.min(width - 2 * s(24) - insets.left - insets.right, (height - 2 * safeY - s(160)) * 16 / 9));
  const glassHeight = Math.max(200, glassWidth * 9 / 16);
  const endCount = endingCountdown(snapshot.remainingMs);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.navy }}
      contentContainerStyle={{ flexGrow: 1, alignItems: "center", justifyContent: "center", gap: s(12),
        paddingHorizontal: Math.max(s(12), insets.left, insets.right), paddingVertical: Math.max(s(12), insets.top, insets.bottom) }}
      accessibilityLabel="Playing YouTube">
      <View style={{ width: glassWidth, height: glassHeight, backgroundColor: "#000" }}>
        {player.attached && !noPlayableSlate && videoId ? (
          <YoutubePlayerView ref={player.nativeRef} style={styles.player} onPlayerEvent={player.onNativeEvent} />
        ) : (
          <View style={styles.slate}>
            <Text style={[styles.slateTitle, { fontSize: s(30) }]}>Nothing playable on this channel</Text>
            <Text style={[styles.slateBody, { fontSize: s(20) }]}>Choose another video or channel. The watch timer keeps counting down.</Text>
          </View>
        )}
      </View>
      <View style={{ width: glassWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: s(8) }}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.chN, { fontSize: s(22) }]} numberOfLines={1}>
            {channelLabel ? `CH ${channelLabel} · ` : ""}{activeChannel?.title ?? videoTitle ?? "YouTube"}
          </Text>
          <Text style={{ color: colors.muted, fontSize: s(16) }}>YouTube player</Text>
        </View>
        <QuietLink label="Parent settings" onPress={onOpenSettings} />
        <View style={styles.led} accessibilityLabel={`${formatRemaining(snapshot.remainingMs)} remaining`}>
          <Text style={[styles.ledNum, { fontSize: s(26), color: endCount != null ? colors.coral : colors.green }]}>
            {formatRemaining(snapshot.remainingMs)}
          </Text>
          <Text style={[styles.ledCap, { fontSize: s(11) }]}>LEFT</Text>
        </View>
      </View>
      <View style={{ width: glassWidth, flexDirection: "row", alignItems: "center", gap: s(8) }}>
        <TransportButton label="Next video" onPress={() => void onNextVideo()} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: s(8) }}>
          {channels.map((channel) => <ChannelChip key={channel.entryId}
            number={formatChannelNumber(channel.number)} title={channel.title}
            selected={channel.entryId === channelEntryId} onPress={() => onTuneChannel(channel.entryId)} />)}
        </ScrollView>
      </View>
    </ScrollView>
  );
}

const TUBE = { bezel: "#14110E", lip: "#0C0B0A", line: "#2A2622" } as const;

const styles = StyleSheet.create({
  readyScroll: { flex: 1, minHeight: 0 },
  readyBody: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    minHeight: 0,
  },
  readyBodyCompact: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  readyCopy: {
    flex: 1,
    minWidth: 0,
    justifyContent: "center",
  },
  readyTitle: { color: colors.offWhite, fontWeight: "700" },
  readySub: { color: colors.muted, maxWidth: "95%" },
  availCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.scrim,
    borderWidth: 1,
    borderColor: colors.white10,
    alignSelf: "flex-start",
  },
  availIcon: { color: colors.amber },
  availTime: { color: colors.offWhite, fontWeight: "700" },
  availLabel: { color: colors.muted, fontWeight: "500" },
  warn: { color: colors.amber },
  nextCardCompact: { flex: 0, maxHeight: 280 },
  nextCard: {
    flex: 0.9,
    backgroundColor: colors.panelScrim,
    borderWidth: 1,
    borderColor: colors.white10,
    alignSelf: "stretch",
    maxHeight: "80%",
    minWidth: 0,
    justifyContent: "center",
  },
  nextArt: {
    alignSelf: "stretch",
    flex: 1,
    backgroundColor: "#2A4059",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 0,
    overflow: "hidden",
  },
  nextThumb: {
    width: "100%",
    height: "100%",
  },
  emptyPress: {
    flex: 0.9,
    alignSelf: "stretch",
    maxHeight: "80%",
    minWidth: 0,
  },
  emptyFill: { flex: 1, maxHeight: "100%" },
  emptyArt: {
    backgroundColor: colors.panel2,
    borderWidth: 1,
    borderColor: colors.white10,
  },
  emptyRing: {
    borderColor: colors.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyPlus: {
    color: colors.coral,
    fontWeight: "700",
    textAlign: "center",
    includeFontPadding: false,
  },
  nextTitle: { color: colors.offWhite, fontWeight: "700" },
  nextSub: { color: colors.muted },
  restCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 0,
  },
  ringWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  countdown: {
    color: colors.offWhite,
    fontWeight: "700",
  },
  breakLabel: {
    color: colors.green,
    fontWeight: "700",
    letterSpacing: 1,
    marginTop: 4,
  },
  restNote: { color: colors.muted, textAlign: "center", maxWidth: "70%" },
  restNoteMuted: {
    color: colors.muted,
    textAlign: "center",
    maxWidth: "75%",
    opacity: 0.85,
  },
  restFooter: { flexShrink: 0 },
  playingRoot: {
    flex: 1,
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  keySink: { position: "absolute", width: 1, height: 1, opacity: 0 },
  touchShield: {
    ...StyleSheet.absoluteFill,
    zIndex: 8,
    backgroundColor: "transparent",
  },
  transportCol: { alignSelf: "stretch" },
  transport: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  transportHit: { alignSelf: "center" },
  transportDisabled: { opacity: 0.45 },
  transportInner: {
    borderWidth: 1,
    borderColor: colors.white20,
    backgroundColor: colors.panel2,
  },
  transportLabel: { color: colors.offWhite, fontWeight: "700" },
  channelRow: { alignItems: "center", paddingHorizontal: 2 },
  channelChip: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.white20,
    backgroundColor: colors.panel2,
  },
  channelChipOn: {
    borderColor: colors.coral,
    backgroundColor: colors.coral,
  },
  channelChipNum: {
    color: colors.amber,
    fontFamily: "monospace",
    fontWeight: "700",
  },
  channelChipNumOn: { color: colors.navy },
  channelChipTitle: { color: colors.offWhite, fontWeight: "600", flexShrink: 1 },
  channelChipTitleOn: { color: colors.navy },
  bezel: {
    backgroundColor: TUBE.bezel,
    borderWidth: 1,
    borderColor: TUBE.line,
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 16 },
    elevation: 8,
  },
  lip: {
    width: "100%",
    backgroundColor: TUBE.lip,
    borderWidth: 1,
    borderColor: TUBE.line,
  },
  glass: {
    width: "100%",
    aspectRatio: 16 / 9,
    overflow: "hidden",
    backgroundColor: "#000",
  },
  player: { ...StyleSheet.absoluteFill },
  slate: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  slateTitle: {
    color: colors.offWhite,
    fontWeight: "700",
    textAlign: "center",
  },
  slateBody: { color: colors.offWhite, textAlign: "center" },
  shutter: {
    position: "absolute",
    left: 0,
    right: 0,
    height: "50%",
    backgroundColor: "#000",
    zIndex: 2,
  },
  shutterTop: { top: 0 },
  shutterBottom: { bottom: 0 },
  reducedCover: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000",
    zIndex: 2,
  },
  veil: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "#000",
    zIndex: 3,
  },
  slitGlow: {
    position: "absolute",
    left: "8%",
    right: "8%",
    top: "50%",
    height: 8,
    marginTop: -4,
    backgroundColor: "rgba(248, 198, 93, 0.35)",
    zIndex: 4,
  },
  slit: {
    position: "absolute",
    left: "10%",
    right: "10%",
    top: "50%",
    height: 2,
    marginTop: -1,
    backgroundColor: colors.amber,
    zIndex: 5,
  },
  osd: {
    ...StyleSheet.absoluteFill,
    zIndex: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  osdNum: {
    color: colors.amber,
    fontFamily: "monospace",
    fontWeight: "700",
    letterSpacing: 2,
    textShadowColor: "rgba(0, 0, 0, 0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 12,
  },
  osdTitle: {
    maxWidth: "70%",
    color: colors.offWhite,
    fontWeight: "600",
    textAlign: "center",
    textShadowColor: "rgba(0, 0, 0, 0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 8,
  },
  endCount: {
    ...StyleSheet.absoluteFill,
    zIndex: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  endDigit: {
    color: colors.amber,
    fontFamily: "monospace",
    fontWeight: "700",
    textShadowColor: "rgba(0, 0, 0, 0.7)",
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 18,
  },
  chin: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chRead: { flexDirection: "row", alignItems: "baseline", minWidth: 72 },
  chK: {
    color: colors.amber,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  chN: {
    color: colors.offWhite,
    fontFamily: "monospace",
    fontWeight: "700",
  },
  markWrap: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: {
    color: "rgba(245, 242, 234, 0.38)",
    fontWeight: "600",
    letterSpacing: 3,
  },
  led: { alignItems: "flex-end", justifyContent: "center" },
  ledNum: {
    color: colors.amber,
    fontFamily: "monospace",
    fontWeight: "700",
    letterSpacing: 1,
  },
  ledCap: {
    color: colors.amber,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
});
