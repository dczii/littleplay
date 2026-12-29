import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import Animated from "react-native-reanimated";
import {
  useSafeAreaInsets,
  type EdgeInsets,
} from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { PRODUCT_NAME } from "@littleplay/core";
import {
  formatChannelNumber,
  type PlaybackChannel,
} from "../../player/channels";
import { colors } from "../../theme/tokens";
import { ReminderInvitation } from "../components/ReminderControls";
import { CrossfadeImage } from "../components/CrossfadeImage";
import { ScreenAtmosphere, TimerMark } from "../components/ScreenChrome";
import { usePressScale } from "../motion/usePressScale";
import {
  emptyPosterCopy,
  minutesLabel,
  readyBlock,
  readyCopy,
  type ReadyBlock,
  type ReadyProps,
} from "./readyModel";

/** Shortest side, in dp, of the smallest landscape phone and of a 10" tablet. */
const SMALL_SIDE = 320;
const LARGE_SIDE = 800;
/** Narrower than this (portrait tablets, near-square foldables) stacks the poster above the copy. */
const SIDE_BY_SIDE_RATIO = 1.2;
/** Posters read as a hero; past this they only push the copy aside. */
const MAX_ART_WIDTH = 720;
/** "Continue watching", the longest action label, measures about 8.1 em in bold Roboto. */
const ACTION_LABEL_EM = 8.4;
/** Large system text grows the action label up to this; beyond it the label wraps. */
const ACTION_TEXT_MAX_SCALE = 1.6;
/** However long the label, the poster keeps at least this share of the row. */
const MIN_ART_SHARE = 0.4;

type Metrics = ReturnType<typeof touchMetrics>;

/**
 * Sizes grow smoothly with the shortest side, so a 320 dp phone, a 412 dp
 * phone, an unfolded foldable and a tablet each get proportionate type and art
 * without breakpoint cliffs. Touch targets never drop below 48 dp.
 */
function touchMetrics(
  width: number,
  height: number,
  fontScale: number,
  insets: EdgeInsets,
) {
  const t = Math.min(
    1,
    Math.max(
      0,
      (Math.min(width, height) - SMALL_SIDE) / (LARGE_SIDE - SMALL_SIDE),
    ),
  );
  const at = (small: number, large: number) =>
    Math.round(small + (large - small) * t);
  const gutter = at(16, 40);
  const padLeft = Math.max(gutter, insets.left + 12);
  const padRight = Math.max(gutter, insets.right + 12);
  const padTop = Math.max(at(8, 24), insets.top);
  const padBottom = Math.max(at(14, 36), insets.bottom);
  const header = at(48, 56);
  const stack = at(10, 18);
  const posterTitle = at(15, 22);
  const posterSub = at(12, 15);
  const gap = at(20, 48);
  const button = at(48, 60);
  const buttonText = at(16, 20);

  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom - header;
  const caption = (posterTitle * 1.35 + posterSub * 1.45) * fontScale + stack;
  const sideBySide = width >= height * SIDE_BY_SIDE_RATIO;
  // The play label must fit on one line, so the copy column claims the
  // button's width first and the poster takes what is left.
  const actionWidth = Math.ceil(
    button * 0.9 +
      4 +
      buttonText * 1.6 +
      buttonText * Math.min(fontScale, ACTION_TEXT_MAX_SCALE) * ACTION_LABEL_EM,
  );
  const artRoom = Math.max(innerW * MIN_ART_SHARE, innerW - gap - actionWidth);
  const artWidth = Math.round(
    sideBySide
      ? Math.min(
          artRoom,
          Math.max(
            200,
            Math.min(
              innerW * 0.54,
              ((innerH - caption) * 16) / 9,
              MAX_ART_WIDTH,
            ),
          ),
        )
      : Math.min(innerW, 640),
  );

  return {
    padLeft,
    padRight,
    padTop,
    padBottom,
    header,
    gap,
    stack,
    sideBySide,
    artWidth,
    title: at(26, 44),
    sub: at(14, 19),
    pill: at(14, 17),
    button,
    buttonText,
    buttonMax: Math.max(at(300, 400), actionWidth),
    badge: at(52, 88),
    posterTitle,
    posterSub,
    radius: at(14, 24),
    mark: at(24, 32),
    brand: at(17, 22),
    link: at(15, 17),
  };
}

/** Ready screen for phones and tablets: the up-next poster is the play button's twin. */
export function TouchReadyScreen({
  snapshot,
  reminders,
  onContinue,
  onOpenSettings,
  onManageContent,
  allowlistEmpty,
  trialEnded,
  catalogOnly = false,
  continueBusy = false,
  noPlayable,
  continueError = null,
  upNext = null,
}: ReadyProps) {
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const m = touchMetrics(width, height, fontScale, insets);
  const block = readyBlock({ allowlistEmpty, trialEnded, noPlayable });
  const copy = readyCopy(block, true, catalogOnly);
  const watchMin = Math.round(snapshot.policy.watchDurationMs / 60_000);
  const fix = block === "plan" ? onOpenSettings : onManageContent;
  const busy = !block && continueBusy;
  const act = block ? fix : onContinue;

  const poster = (
    <HeroPoster
      m={m}
      channel={upNext}
      block={block}
      busy={busy}
      onPress={act}
    />
  );
  const copyColumn = (
    <View
      style={[
        styles.copy,
        { gap: m.stack },
        m.sideBySide ? styles.copySide : { width: m.artWidth },
      ]}
    >
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.5}
        style={[
          styles.title,
          {
            fontSize: m.title,
            lineHeight: Math.round(m.title * 1.16),
            letterSpacing: -m.title * 0.01,
          },
        ]}
      >
        {copy.title}
      </Text>
      <Text
        style={[
          styles.sub,
          { fontSize: m.sub, lineHeight: Math.round(m.sub * 1.45) },
        ]}
      >
        {copy.sub}
      </Text>
      {block ? null : <WatchPill m={m} minutes={watchMin} />}
      {continueError && !block ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[
            styles.warn,
            { fontSize: m.sub, lineHeight: Math.round(m.sub * 1.4) },
          ]}
        >
          {continueError}
        </Text>
      ) : null}
      <PrimaryAction
        m={m}
        label={busy ? "Checking…" : copy.action}
        icon={block ? "none" : "play"}
        busy={busy}
        onPress={act}
      />
      {reminders ? <ReminderInvitation reminders={reminders} /> : null}
    </View>
  );

  return (
    <View style={styles.screen} accessibilityLabel="Continue watching">
      <ScreenAtmosphere variant="ready" />
      <View
        style={[
          styles.safe,
          {
            paddingLeft: m.padLeft,
            paddingRight: m.padRight,
            paddingTop: m.padTop,
            paddingBottom: m.padBottom,
          },
        ]}
      >
        <View style={[styles.header, { height: m.header }]}>
          <View style={[styles.brand, { gap: Math.round(m.mark * 0.4) }]}>
            <TimerMark size={m.mark} />
            <Text style={[styles.brandText, { fontSize: m.brand }]}>
              {PRODUCT_NAME}
            </Text>
          </View>
          {/* Up here and quiet, away from the thumb that taps play. */}
          {block === "plan" ? null : (
            <Pressable
              onPress={onOpenSettings}
              accessibilityRole="button"
              accessibilityLabel="Parent settings"
              android_ripple={{ color: colors.white10, borderless: false }}
              style={styles.link}
            >
              <Text style={[styles.linkText, { fontSize: m.link }]}>
                Parent settings
              </Text>
            </Pressable>
          )}
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.body,
            m.sideBySide ? styles.bodySide : styles.bodyStacked,
            { gap: m.sideBySide ? m.gap : m.stack * 2 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {m.sideBySide ? (
            <>
              {copyColumn}
              {poster}
            </>
          ) : (
            <>
              {poster}
              {copyColumn}
            </>
          )}
        </ScrollView>
      </View>
    </View>
  );
}

function WatchPill({ m, minutes }: { m: Metrics; minutes: number }) {
  const icon = Math.round(m.pill * 1.25);
  return (
    <View
      style={[
        styles.pill,
        {
          paddingVertical: Math.round(m.pill * 0.5),
          paddingLeft: Math.round(m.pill * 0.7),
          paddingRight: Math.round(m.pill * 0.95),
          gap: Math.round(m.pill * 0.45),
        },
      ]}
    >
      <Svg width={icon} height={icon} viewBox="0 0 24 24">
        <Circle
          cx={12}
          cy={13}
          r={8}
          stroke={colors.amber}
          strokeWidth={2.2}
          fill="none"
        />
        <Path
          d="M12 9.5V13l2.4 1.6M9.5 3h5"
          stroke={colors.amber}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </Svg>
      <Text style={[styles.pillText, { fontSize: m.pill }]}>
        <Text style={styles.pillStrong}>{minutesLabel(minutes)}</Text> to watch
      </Text>
    </View>
  );
}

function PlayGlyph({ size, color }: { size: number; color: string }) {
  // The centroid sits at the viewBox centre, so the triangle looks centred.
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M8.5 5.2v13.6L19 12z"
        fill={color}
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function PrimaryAction({
  m,
  label,
  icon,
  busy,
  onPress,
}: {
  m: Metrics;
  label: string;
  icon: "play" | "none";
  busy: boolean;
  onPress: () => void;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      style={[styles.actionHit, { maxWidth: m.buttonMax }]}
    >
      <Animated.View
        style={[
          styles.action,
          {
            minHeight: m.button,
            borderRadius: Math.round(m.button * 0.3),
            paddingHorizontal: Math.round(m.button * 0.45),
            gap: Math.round(m.buttonText * 0.55),
          },
          busy && styles.actionBusy,
          animatedStyle,
        ]}
      >
        {busy ? (
          <ActivityIndicator size="small" color={colors.navy} />
        ) : icon === "play" ? (
          <PlayGlyph
            size={Math.round(m.buttonText * 1.05)}
            color={colors.navy}
          />
        ) : null}
        <Text
          style={[styles.actionLabel, { fontSize: m.buttonText }]}
          maxFontSizeMultiplier={ACTION_TEXT_MAX_SCALE}
          numberOfLines={2}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function HeroPoster({
  m,
  channel,
  block,
  busy,
  onPress,
}: {
  m: Metrics;
  channel: PlaybackChannel | null;
  block: ReadyBlock;
  busy: boolean;
  onPress: () => void;
}) {
  // A gentler press than buttons: the same ratio moves a poster's edges further.
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.985);
  const artHeight = Math.round((m.artWidth * 9) / 16);
  const number = channel ? formatChannelNumber(channel.number) : null;
  const empty = block === "videos" || block === "plan" ? block : null;
  const unplayable = block === "playable";
  const caption = empty
    ? emptyPosterCopy(empty)
    : {
        title: channel?.title ?? "Your playlists",
        sub: unplayable
          ? "Can't play on this device"
          : number
            ? `Up next · Channel ${number}`
            : "Up next",
      };
  const label = empty
    ? caption.title
    : unplayable
      ? `${caption.title}, can't play on this device`
      : `Play ${caption.title}${number ? `, channel ${number}` : ""}`;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={
        empty || unplayable ? caption.sub : "Starts the watch timer"
      }
      accessibilityState={{ disabled: busy, busy }}
      style={{ width: m.artWidth }}
    >
      <Animated.View
        style={[{ gap: Math.round(m.stack * 0.8) }, animatedStyle]}
      >
        <View
          style={[
            styles.art,
            empty && styles.artEmpty,
            { width: m.artWidth, height: artHeight, borderRadius: m.radius },
          ]}
        >
          {empty ? (
            <EmptyMark size={m.badge} />
          ) : (
            <>
              {channel?.thumbnailUrl ? (
                <CrossfadeImage uri={channel.thumbnailUrl} />
              ) : null}
              {unplayable ? <View style={styles.artDim} /> : null}
              {number ? (
                <View
                  style={[
                    styles.chBadge,
                    {
                      top: Math.round(m.radius * 0.6),
                      left: Math.round(m.radius * 0.6),
                      borderRadius: Math.round(m.radius * 0.45),
                      paddingVertical: Math.round(m.posterSub * 0.3),
                      paddingHorizontal: Math.round(m.posterSub * 0.6),
                    },
                  ]}
                >
                  <Text style={[styles.chBadgeText, { fontSize: m.posterSub }]}>
                    CH {number}
                  </Text>
                </View>
              ) : null}
              {unplayable ? null : <PlayBadge size={m.badge} busy={busy} />}
            </>
          )}
        </View>
        <View style={styles.caption}>
          <Text
            style={[styles.posterTitle, { fontSize: m.posterTitle }]}
            numberOfLines={1}
          >
            {caption.title}
          </Text>
          <Text
            style={[styles.posterSub, { fontSize: m.posterSub }]}
            numberOfLines={1}
          >
            {caption.sub}
          </Text>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function PlayBadge({ size, busy }: { size: number; busy: boolean }) {
  return (
    <View style={styles.center} pointerEvents="none">
      <View
        style={[
          styles.playBadge,
          { width: size, height: size, borderRadius: size / 2 },
          // The button beside it already spins; one spinner is enough.
          busy && styles.playBadgeBusy,
        ]}
      >
        <PlayGlyph size={Math.round(size * 0.46)} color={colors.navy} />
      </View>
    </View>
  );
}

function EmptyMark({ size }: { size: number }) {
  return (
    <View
      style={[
        styles.emptyRing,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: Math.max(2, size / 24),
        },
      ]}
    >
      <Svg width={size * 0.42} height={size * 0.42} viewBox="0 0 24 24">
        <Path
          d="M12 4v16M4 12h16"
          stroke={colors.coral}
          strokeWidth={3}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.navy },
  safe: { flex: 1, minHeight: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexShrink: 0,
  },
  brand: { flexDirection: "row", alignItems: "center", flexShrink: 1 },
  brandText: { color: colors.offWhite, fontWeight: "800" },
  link: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
    marginRight: -12,
    borderRadius: 12,
    overflow: "hidden",
  },
  linkText: { color: colors.muted, fontWeight: "600" },
  scroll: { flex: 1 },
  body: { flexGrow: 1, justifyContent: "center" },
  bodySide: { flexDirection: "row", alignItems: "center" },
  bodyStacked: {
    flexDirection: "column",
    alignItems: "center",
    paddingVertical: 12,
  },
  copy: { minWidth: 0, alignItems: "flex-start" },
  copySide: { flex: 1 },
  title: { color: colors.offWhite, fontWeight: "700" },
  sub: { color: colors.muted },
  warn: { color: colors.amber },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.scrim,
    borderWidth: 1,
    borderColor: colors.white10,
    borderRadius: 999,
  },
  pillText: { color: colors.muted, fontWeight: "500" },
  pillStrong: {
    color: colors.offWhite,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  actionHit: { alignSelf: "stretch", marginTop: 4 },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.coral,
    borderWidth: 2,
    borderColor: colors.coral,
  },
  actionBusy: { opacity: 0.7 },
  actionLabel: {
    color: colors.navy,
    fontWeight: "700",
    flexShrink: 1,
    textAlign: "center",
  },
  art: {
    backgroundColor: "#22344B",
    borderWidth: 1,
    borderColor: colors.white10,
    overflow: "hidden",
  },
  artEmpty: {
    backgroundColor: colors.panel2,
    alignItems: "center",
    justifyContent: "center",
  },
  artDim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(10,16,28,0.55)",
  },
  chBadge: { position: "absolute", backgroundColor: "rgba(10,16,28,0.78)" },
  chBadgeText: {
    color: colors.amber,
    fontFamily: "monospace",
    fontWeight: "700",
    letterSpacing: 1,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  playBadge: {
    backgroundColor: colors.coral,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(245,242,234,0.35)",
    shadowColor: "#000",
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  playBadgeBusy: { opacity: 0.6 },
  emptyRing: {
    borderColor: colors.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  caption: { gap: 2 },
  posterTitle: { color: colors.offWhite, fontWeight: "700" },
  posterSub: { color: colors.muted },
});
