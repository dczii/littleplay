import { useEffect, useRef, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import type { AllowlistEntry } from "@littleplay/core";
import { TvButton } from "../components/TvButton";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";
import { duration, EASE_OUT, popScaleFrom } from "../../theme/motion";
import { usePressScale } from "../motion/usePressScale";
import type { AllowlistRepository } from "../../data/allowlistRepo";
import { PRESET_PLAYLISTS } from "../../content/presetPlaylists";
import { filterPresetEntries, presetEntry } from "../../subscriptions/catalog";

function posterUrl(url: string): string {
  return url.replace("/hqdefault.jpg", "/mqdefault.jpg");
}

type Props = {
  allowlist: AllowlistRepository;
  onSaved: (entries: AllowlistEntry[]) => void;
  onBack?: () => void;
  catalogOnly?: boolean;
  catalogAvailable?: boolean;
  mode?: "wizard" | "manage";
};

function CheckBadge({
  size,
  fontSize,
  top,
  right,
}: {
  size: number;
  fontSize: number;
  top: number;
  right: number;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(reduced ? 1 : popScaleFrom);
  const opacity = useSharedValue(reduced ? 1 : 0);

  useEffect(() => {
    opacity.set(
      withTiming(1, { duration: duration.fast, easing: EASE_OUT }),
    );
    if (!reduced) {
      scale.set(
        withTiming(1, { duration: duration.fast, easing: EASE_OUT }),
      );
    }
  }, [opacity, reduced, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ scale: scale.get() }],
  }));

  return (
    <Animated.View
      style={[
        styles.check,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          top,
          right,
        },
        animatedStyle,
      ]}
    >
      <Text style={{ color: colors.navy, fontSize, fontWeight: "700" }}>✓</Text>
    </Animated.View>
  );
}

function PlaylistCard({
  title,
  description,
  thumbnailUrl,
  checked,
  onPress,
  preferFocus,
  s,
}: {
  title: string;
  description: string;
  thumbnailUrl: string | null;
  checked: boolean;
  onPress: () => void;
  preferFocus?: boolean;
  s: (n: number) => number;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale();
  const { compact } = useLayout();

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      {...(preferFocus ? ({ hasTVPreferredFocus: true } as object) : {})}
      style={({ focused }) => [
        styles.card,
        compact && styles.cardCompact,
        {
          borderRadius: s(20),
          padding: s(12),
          borderColor: focused
            ? colors.coral
            : checked
              ? colors.white20
              : colors.white10,
          backgroundColor: checked ? colors.panel2 : colors.panel,
        },
      ]}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={title}
    >
      <Animated.View
        style={[styles.cardInner, { gap: s(8) }, animatedStyle]}
      >
        <View style={[styles.thumbWrap, { borderRadius: s(14) }]}>
          {thumbnailUrl ? (
            <Image
              source={{ uri: posterUrl(thumbnailUrl) }}
              style={styles.thumb}
              resizeMode="cover"
            />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]} />
          )}
          {checked ? (
            <CheckBadge
              size={s(32)}
              fontSize={s(18)}
              top={s(10)}
              right={s(10)}
            />
          ) : null}
        </View>
        <Text style={[styles.cardTitle, { fontSize: s(20) }]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[styles.cardSub, { fontSize: s(15) }]} numberOfLines={1}>
          {description}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

export function ChooseContentScreen({
  allowlist,
  onSaved,
  onBack,
  catalogOnly = false,
  catalogAvailable = true,
  mode = "wizard",
}: Props) {
  const { s, compact } = useLayout();
  const [selected, setSelected] = useState<Map<string, AllowlistEntry>>(
    () => {
      const entries = allowlist.list();
      const initial = catalogOnly && catalogAvailable
        ? filterPresetEntries(entries)
        : entries.filter((entry) => entry.source === "Catalog");
      return new Map(initial.map((entry) => [entry.id, entry]));
    },
  );
  const initialIds = useRef(new Set(selected.keys()));

  function togglePreset(id: string) {
    if (!catalogAvailable) return;
    const preset = PRESET_PLAYLISTS.find((p) => p.id === id);
    if (!preset) return;

    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(id)) {
        next.delete(id);
        return next;
      }
      next.set(id, presetEntry(preset, Date.now()));
      return next;
    });
  }

  const managing = mode === "manage";
  const hasChanges =
    selected.size !== initialIds.current.size ||
    [...selected.keys()].some((id) => !initialIds.current.has(id));
  const manualCount = catalogOnly ? 0 : allowlist
    .list()
    .filter((entry) => entry.source !== "Catalog").length;
  const saveDisabled =
    selected.size + manualCount === 0 || (managing && !hasChanges);

  return (
    <ScreenShell
      accessibilityLabel={managing ? "Manage playlists" : "Choose playlists"}
    >
      <ScreenHeader
        section={managing ? "Parent settings" : "Content setup"}
        title={managing ? "Manage playlists" : "Choose playlists"}
        subtitle={
          !catalogAvailable
            ? "Your free trial has ended. Choose a plan to keep watching."
            : managing
            ? compact
              ? "Tap a show to add or remove it, then save your changes."
              : "Press OK to add or remove shows, then save your changes."
            : catalogOnly ? "Pick one or more built-in shows." : "Pick one or more shows. No YouTube sign-in needed."
        }
      />
      {/* Android's ScrollView scrolls the focused card into view on D-pad moves. */}
      <ScrollView
        style={[styles.gridScroll, { marginTop: s(16) }]}
        contentContainerStyle={[
          styles.grid,
          { gap: s(16), paddingBottom: s(8) },
        ]}
        fadingEdgeLength={s(48)}
        showsVerticalScrollIndicator={false}
      >
        {(catalogAvailable ? PRESET_PLAYLISTS : []).map((item, index) => (
          <PlaylistCard
            key={item.id}
            title={item.title}
            description={item.description}
            thumbnailUrl={item.thumbnailUrl}
            checked={selected.has(item.id)}
            onPress={() => togglePreset(item.id)}
            preferFocus={index === 0}
            s={s}
          />
        ))}
      </ScrollView>
      <View style={[styles.footer, { gap: s(16), paddingTop: s(12) }]}>
        <View style={[styles.footerMeta, { gap: s(20) }]}>
          {onBack ? (
            <TvButton label="Back" variant="secondary" onPress={onBack} />
          ) : null}
          <View style={styles.selectionSummary}>
            <Text style={[styles.count, { fontSize: s(22) }]}>
              {catalogAvailable
                ? `${selected.size} of ${PRESET_PLAYLISTS.length} shows selected`
                : "Free-trial access ended"}
            </Text>
            {managing ? (
              <Text
                style={[
                  styles.changeStatus,
                  hasChanges && styles.changeStatusPending,
                  { fontSize: s(16) },
                ]}
              >
                {hasChanges ? "Unsaved changes" : "No changes yet"}
              </Text>
            ) : null}
          </View>
        </View>
        <TvButton
          label={managing ? "Save changes" : "Save playlists"}
          disabled={saveDisabled || !catalogAvailable}
          onPress={() => {
            if (catalogOnly) {
              // Apply the parent's edits without replacing hidden or concurrently added phone entries.
              for (const id of initialIds.current) {
                if (!selected.has(id)) allowlist.remove(id);
              }
              for (const [id, entry] of selected) {
                if (!initialIds.current.has(id)) allowlist.upsert(entry);
              }
            } else {
              allowlist.replaceSource("Catalog", [...selected.values()]);
            }
            onSaved(allowlist.list());
          }}
        />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  gridScroll: {
    flex: 1,
    minHeight: 0,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
  },
  card: {
    width: "23.5%",
    flexGrow: 0,
    flexShrink: 0,
    borderWidth: 4,
  },
  cardCompact: { width: "48%" },
  cardInner: {},
  thumbWrap: {
    width: "100%",
    aspectRatio: 16 / 9,
    overflow: "hidden",
    backgroundColor: colors.panel2,
  },
  thumb: { width: "100%", height: "100%" },
  thumbEmpty: { opacity: 0.5 },
  check: {
    position: "absolute",
    backgroundColor: colors.coral,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: { color: colors.offWhite, fontWeight: "700" },
  cardSub: { color: colors.muted, fontWeight: "500" },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: "auto",
    flexShrink: 0,
  },
  footerMeta: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 1,
  },
  selectionSummary: {
    flexShrink: 1,
  },
  count: { color: colors.offWhite, fontWeight: "600" },
  changeStatus: { color: colors.muted, fontWeight: "500" },
  changeStatusPending: { color: colors.amber },
});
