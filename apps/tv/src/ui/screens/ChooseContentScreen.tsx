import { useEffect, useRef, useState } from "react";
import {
  Image,
  Platform,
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
import { YoutubeSearch } from "../components/YoutubeSearch";
import { ScreenHeader, ScreenShell } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";
import { duration, EASE_OUT, popScaleFrom } from "../../theme/motion";
import { usePressScale } from "../motion/usePressScale";
import type { AllowlistRepository } from "../../data/allowlistRepo";
import { analytics } from "../../analytics";
import { PRESET_PLAYLISTS } from "../../content/presetPlaylists";
import { filterPresetEntries, presetEntry } from "../../subscriptions/catalog";
import type { ShowCard } from "../../phone/linkHandler";

function changedFrom(now: Map<string, unknown>, before: Set<string>): boolean {
  return now.size !== before.size || [...now.keys()].some((id) => !before.has(id));
}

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
  const { s } = useLayout();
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
  // YouTube links added by search or the phone page. Edits wait for Save, like the shows above.
  const [manual, setManual] = useState<Map<string, AllowlistEntry>>(() =>
    new Map(catalogOnly ? [] : allowlist
      .list()
      .filter((entry) => entry.source !== "Catalog")
      .map((entry) => [entry.id, entry])),
  );
  const initialManualIds = useRef(new Set(manual.keys()));
  const touch = !Platform.isTV;
  // The TV adds links from the QR page; phones and tablets search here.
  const searchable = touch && !catalogOnly;

  function togglePreset(id: string) {
    if (!catalogAvailable) return;
    const preset = PRESET_PLAYLISTS.find((p) => p.id === id);
    if (!preset) return;

    analytics.action(selected.has(id) ? "content.remove" : "content.add");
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

  function toggleCard(card: ShowCard) {
    // A search can surface a built-in show; keep it a catalog pick.
    if (PRESET_PLAYLISTS.some((preset) => preset.id === card.id)) {
      togglePreset(card.id);
      return;
    }
    analytics.action(manual.has(card.id) ? "content.remove" : "content.add");
    setManual((prev) => {
      const next = new Map(prev);
      if (next.has(card.id)) {
        next.delete(card.id);
        return next;
      }
      next.set(card.id, {
        id: card.id,
        kind: card.kind,
        title: card.title.trim() || card.id,
        thumbnailUrl: card.thumbnailUrl,
        embeddable: null,
        source: "ManualUrl",
        addedAtWallMs: Date.now(),
        lastProbedWallMs: null,
      });
      return next;
    });
  }

  function removeManual(id: string) {
    analytics.action("content.remove");
    setManual((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }

  const managing = mode === "manage";
  const hasChanges =
    changedFrom(selected, initialIds.current) ||
    changedFrom(manual, initialManualIds.current);
  const saveDisabled =
    selected.size + manual.size === 0 || (managing && !hasChanges);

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
            ? searchable
              ? "Search YouTube or tap a built-in show, then save your changes."
              : touch
              ? "Tap a show to add or remove it, then save your changes."
              : "Press OK to add or remove shows, then save your changes."
            : catalogOnly ? "Pick one or more built-in shows." : "Pick one or more shows. No YouTube sign-in needed."
        }
      />
      {/* Android's ScrollView scrolls the focused card into view on D-pad moves. */}
      <ScrollView
        style={[styles.gridScroll, { marginTop: s(16) }]}
        contentContainerStyle={{ gap: s(16), paddingBottom: s(8) }}
        fadingEdgeLength={s(48)}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {searchable ? (
          <YoutubeSearch
            picks={[...manual.values()]}
            isAdded={(id) => selected.has(id) || manual.has(id)}
            onToggle={toggleCard}
            onRemove={removeManual}
          />
        ) : null}
        {searchable && catalogAvailable ? (
          <Text accessibilityRole="header" style={styles.touchHeading}>Built-in shows</Text>
        ) : null}
        <View style={[styles.grid, { gap: s(16) }]}>
        {(catalogAvailable ? PRESET_PLAYLISTS : []).map((item, index) => (
          <PlaylistCard
            key={item.id}
            title={item.title}
            description={item.description}
            thumbnailUrl={item.thumbnailUrl}
            checked={selected.has(item.id)}
            onPress={() => togglePreset(item.id)}
            preferFocus={index === 0 && !searchable}
            s={s}
          />
        ))}
        </View>
      </ScrollView>
      <View style={[styles.footer, { gap: s(16), paddingTop: s(12) }]}>
        <View style={[styles.footerMeta, { gap: s(20) }]}>
          {onBack ? (
            <TvButton label="Back" variant="secondary" onPress={onBack} />
          ) : null}
          <View style={styles.selectionSummary}>
            <Text style={[styles.count, { fontSize: s(22) }]}>
              {!catalogAvailable
                ? "Free-trial access ended"
                : searchable
                ? `${selected.size} built-in · ${manual.size} from YouTube`
                : `${selected.size} of ${PRESET_PLAYLISTS.length} shows selected`}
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
            const before = analytics.enabled ? new Set(allowlist.list().map(e => e.id)) : null;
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
              // Diff, not replace, so links the phone page added meanwhile stay.
              for (const id of initialManualIds.current) {
                if (!manual.has(id)) allowlist.remove(id);
              }
              for (const [id, entry] of manual) {
                if (!initialManualIds.current.has(id)) allowlist.upsert(entry);
              }
            }
            const saved = allowlist.list();
            if (before) for (const entry of saved) {
              if (before.has(entry.id)) continue;
              const preset = PRESET_PLAYLISTS.find(p => p.id === entry.id);
              analytics.record({ kind: "content_added", source: preset ? "built_in" : "manual",
                collection: preset?.collection ?? "other" });
            }
            onSaved(saved);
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
  touchHeading: { color: colors.offWhite, fontSize: 17, fontWeight: "700" },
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
