import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import type { AllowlistEntry } from "@littleplay/core";
import { YoutubeSearch } from "../components/YoutubeSearch";
import { ScreenShell, TimerMark } from "../components/ScreenChrome";
import { colors, useLayout } from "../../theme/tokens";
import { usePressScale } from "../motion/usePressScale";
import type { AllowlistRepository } from "../../data/allowlistRepo";
import { analytics } from "../../analytics";
import { PRESET_PLAYLISTS } from "../../content/presetPlaylists";
import { isCatalogEntry, presetEntry } from "../../subscriptions/catalog";
import { discoveryEntry } from "../../content/discoveryCatalog";
import { useDiscoveryCatalog } from "../../content/useDiscoveryCatalog";
import { refreshDiscoveryMetadata } from "../../content/refreshDiscoveryMetadata";
import { youtubeConfig } from "../../youtube/client";
import { hasSelectionChanges, rebaseSelection, saveSelectionDraft, selectionFrom } from "../../content/selectionDraft";
import type { ShowCard } from "../../phone/linkHandler";
import { pickerGridLayout, showStarterPicks } from "../../content/catalogPickerLayout";

function posterUrl(url: string): string {
  return url.replace("/hqdefault.jpg", "/mqdefault.jpg");
}

type Props = {
  allowlist: AllowlistRepository;
  /** Changes when the paired phone or a backup edits the list. */
  liveEntries: AllowlistEntry[];
  onSaved: (entries: AllowlistEntry[]) => void;
  onBack?: () => void;
  catalogOnly?: boolean;
  mode?: "wizard" | "manage";
};

function PlaylistCard({
  title, description, thumbnailUrl, checked, onPress, cardWidth, touch, s,
}: {
  title: string;
  description: string;
  thumbnailUrl: string | null;
  checked: boolean;
  onPress: () => void;
  cardWidth: number;
  touch: boolean;
  s: (n: number) => number;
}) {
  const { animatedStyle, onPressIn, onPressOut } = usePressScale(0.97);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imageUrl = thumbnailUrl ? posterUrl(thumbnailUrl) : null;
  const size = touch ? 26 : s(38);
  const titleSize = touch ? 15 : s(23);
  const titleLine = touch ? 20 : s(30);
  const subSize = touch ? 12 : s(17);
  const pad = touch ? 8 : s(12);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={touch ? onPressIn : undefined}
      onPressOut={touch ? onPressOut : undefined}
      accessibilityRole="checkbox"
      accessibilityState={{checked}}
      accessibilityLabel={title}
      accessibilityHint={checked ? "Remove from your selection" : "Add to your selection"}
      style={({focused, pressed}) => [styles.card, {
        width: cardWidth, borderRadius: touch ? 13 : s(20), padding: pad,
        borderColor: focused ? colors.offWhite : checked ? colors.coral : colors.white10,
        backgroundColor: checked ? colors.panel2 : colors.panel,
      }, pressed && styles.cardPressed]}
    >
      <Animated.View style={[styles.cardInner, {gap: touch ? 7 : s(9)}, animatedStyle]}>
        <View style={[styles.thumbWrap, {borderRadius: touch ? 8 : s(12)}]}>
          {imageUrl && failedUrl !== imageUrl ? (
            <Image source={{uri: imageUrl}} style={styles.thumb} resizeMode="cover" onError={() => setFailedUrl(imageUrl)} />
          ) : (
            <View style={[styles.thumb, styles.thumbEmpty]}><Text style={[styles.cardSub, {fontSize: subSize}]}>Preview unavailable</Text></View>
          )}
          <View accessible={false} style={[styles.check, checked && styles.checkSelected, {
            width: size, height: size, borderRadius: size / 2, top: pad, right: pad,
          }]}>
            {checked ? <Text style={{color: colors.navy, fontSize: touch ? 16 : s(22), fontWeight: "800"}}>✓</Text> : null}
          </View>
        </View>
        <Text style={[styles.cardTitle, {fontSize: titleSize, lineHeight: titleLine, minHeight: titleLine * 2}]} numberOfLines={2}>{title}</Text>
        <Text style={[styles.cardSub, {fontSize: subSize}]} numberOfLines={1}>{description}</Text>
      </Animated.View>
    </Pressable>
  );
}

function PickerAction({label, onPress, primary = false, disabled = false, touch, s}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  touch: boolean;
  s: (n: number) => number;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress}
      style={({focused, pressed}) => [styles.action, {
        minHeight: touch ? (primary ? 48 : 44) : s(76),
        minWidth: touch ? (primary ? 120 : 72) : s(190),
        paddingHorizontal: touch ? 14 : s(24), paddingVertical: touch ? 8 : s(12),
        borderRadius: touch ? 11 : s(16),
      }, primary && styles.actionPrimary, disabled && styles.actionDisabled,
      focused && !disabled && styles.actionFocused, pressed && !disabled && styles.tabPressed]}>
      <Text style={[styles.actionText, {fontSize: touch ? 15 : s(23)},
        primary && styles.actionPrimaryText, disabled && styles.actionDisabledText]}>{label}</Text>
    </Pressable>
  );
}

type CatalogTab = "popular" | "new" | "selected" | "search";
const TABS: {id: CatalogTab; label: string}[] = [
  {id: "popular", label: "Popular"}, {id: "new", label: "New"}, {id: "selected", label: "Selected"},
];

export function ChooseContentScreen({ allowlist, liveEntries, onSaved, onBack, catalogOnly = false, mode = "wizard" }: Props) {
  const { s, width, height, safeX } = useLayout();
  const touch = !Platform.isTV;
  const compact = touch && height < 500;
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const grid = pickerGridLayout(measuredWidth || width - safeX * 2, touch);
  const spacing = touch ? (compact ? 8 : 14) : s(16);
  const titleSize = touch ? (compact ? 20 : 26) : s(44);
  const smallTextSize = touch ? 13 : s(18);
  const [selection, setSelection] = useState(() => {
    const initial = selectionFrom(allowlist.list(), catalogOnly);
    return {initial, draft: new Map(initial)};
  });
  const [seenEntries, setSeenEntries] = useState(liveEntries);
  if (seenEntries !== liveEntries) {
    setSeenEntries(liveEntries);
    setSelection(prev => rebaseSelection(prev, liveEntries, catalogOnly));
  }
  const {initial, draft} = selection;
  const [tab, setTab] = useState<CatalogTab>("popular");
  const [saveError, setSaveError] = useState("");
  const feed = useDiscoveryCatalog(allowlist);
  const searchable = touch && !catalogOnly;
  const selected = [...draft.values()];
  const manual = selected.filter(entry => !isCatalogEntry(entry) && entry.source !== "Catalog");
  const managing = mode === "manage";
  const hasChanges = hasSelectionChanges(initial, draft);

  useEffect(() => {
    if (tab !== "selected" || feed.loading) return;
    let active = true;
    void refreshDiscoveryMetadata(allowlist, feed.snapshot, youtubeConfig().apiKey).then(changed => {
      if (!active || !changed.length) return;
      setSelection(prev => {
        const next = new Map(prev.draft);
        for (const entry of changed) {
          const existing = next.get(entry.id);
          if (existing?.source === "Discovery" && existing.addedAtWallMs === entry.addedAtWallMs) next.set(entry.id, entry);
        }
        return {...prev, draft: next};
      });
    }).catch(() => {/* Metadata refresh never prevents selection or saving. */});
    return () => { active = false; };
  }, [allowlist, feed.loading, feed.snapshot, tab]);

  function toggle(id: string, entry: AllowlistEntry | null = null) {
    if (!draft.has(id) && !entry) {
      setSaveError("This video is no longer in the catalog. Refresh and choose another.");
      return;
    }
    setSaveError("");
    analytics.action(draft.has(id) ? "content.remove" : "content.add");
    setSelection(prev => {
      const next = new Map(prev.draft);
      if (next.has(id)) next.delete(id);
      else if (entry) next.set(id, entry);
      return {...prev, draft: next};
    });
  }

  function toggleCard(card: ShowCard) {
    const preset = PRESET_PLAYLISTS.find(item => item.id === card.id && item.kind === card.kind);
    const discovered = card.kind === "Video" ? discoveryEntry(feed.snapshot, card.id) : null;
    toggle(card.id, preset ? presetEntry(preset, Date.now()) : discovered ?? {
      id: card.id, kind: card.kind, title: card.title.trim() || card.id, thumbnailUrl: card.thumbnailUrl,
      embeddable: null, source: "ManualUrl", addedAtWallMs: Date.now(), lastProbedWallMs: null,
    });
  }

  const dynamic = tab === "popular" || tab === "new";
  const videos = dynamic ? feed.snapshot?.[tab] ?? [] : [];
  const cards = dynamic ? videos.map(video => ({id: video.id, title: video.title, description: video.channelTitle,
    thumbnailUrl: video.thumbnailUrl, onPress: () => toggle(video.id, discoveryEntry(feed.snapshot, video.id))}))
    : tab === "selected" ? selected.map(entry => {
      const current = entry.source === "Discovery" ? discoveryEntry(feed.snapshot, entry.id) : null;
      return {id: entry.id, title: current?.title ?? entry.title, thumbnailUrl: current?.thumbnailUrl ?? entry.thumbnailUrl,
        description: entry.source === "Discovery" ? "Catalog video" : entry.kind === "Playlist" ? "Playlist" : "Video",
        onPress: () => toggle(entry.id)};
    }) : [];

  const initialLoading = feed.loading && !feed.hasSettled && !feed.snapshot;
  const starter = showStarterPicks(tab, initialLoading, videos.length);
  const starterCards = starter ? PRESET_PLAYLISTS.map(item => ({...item, onPress: () => toggle(item.id, presetEntry(item, Date.now()))})) : [];
  const visibleCards = starter ? starterCards : cards;
  const retry = feed.status === "stale";
  const retryLabel = feed.loading ? "Refreshing…" : "Retry";
  const noResults = dynamic && !videos.length;
  const feedTitle = feed.status === "unavailable" ? "Catalog temporarily unavailable" : "No verified videos yet";
  const title = managing ? "Manage playlists" : "Choose playlists";

  function save() {
    const before = analytics.enabled ? new Set(allowlist.list().map(entry => entry.id)) : null;
    const result = saveSelectionDraft(allowlist, initial, draft, catalogOnly);
    if ("error" in result) { setSaveError(result.error); return; }
    if (before) for (const entry of result.entries) {
      if (before.has(entry.id)) continue;
      const preset = PRESET_PLAYLISTS.find(item => item.id === entry.id);
      analytics.record({kind: "content_added", source: preset || entry.source === "Discovery" ? "built_in" : "manual",
        collection: preset?.collection ?? "other"});
    }
    onSaved(result.entries);
  }

  return (
    <ScreenShell accessibilityLabel={title}>
      <View style={[styles.header, {gap: spacing}]}>
        <TimerMark size={touch ? (compact ? 26 : 32) : s(48)} />
        <View style={styles.headerCopy}>
          <Text accessibilityRole="header" style={[styles.title, {fontSize: titleSize}]}>{title}</Text>
          {!compact ? <Text style={[styles.help, {fontSize: smallTextSize}]}>Choose what your child can watch.</Text> : null}
        </View>
        {onBack ? <PickerAction label="Back" touch={touch} s={s} onPress={onBack} /> : null}
      </View>
      <View style={[styles.tabs, {gap: touch ? 4 : s(6), marginTop: spacing, padding: touch ? 4 : s(6)}]} accessibilityRole="tablist">
        {(searchable ? [...TABS, {id: "search" as const, label: "Search"}] : TABS).map(item => (
          <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected: tab === item.id}}
            onPress={() => setTab(item.id)}
            {...(!touch && item.id === "popular" ? {hasTVPreferredFocus: true} : {})}
            style={({focused, pressed}) => [styles.tab, {minHeight: touch ? 44 : s(68), borderRadius: touch ? 10 : s(12)},
              tab === item.id && styles.tabSelected, focused && styles.tabFocused, pressed && styles.tabPressed]}>
            <Text style={[styles.tabText, {fontSize: touch ? 14 : s(20)}, tab === item.id && styles.tabTextSelected]} numberOfLines={1}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView key={tab} style={[styles.gridScroll, {marginTop: spacing}]}
        onLayout={event => setMeasuredWidth(event.nativeEvent.layout.width)}
        contentContainerStyle={{gap: spacing, paddingBottom: spacing, flexGrow: 1}}
        showsVerticalScrollIndicator={true} keyboardShouldPersistTaps="handled">
        {dynamic && noResults && initialLoading ? (
          <View style={[styles.emptyState, {gap: spacing, padding: spacing * 2}]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.coral} />
            <Text style={[styles.help, {fontSize: smallTextSize}]}>Loading videos…</Text>
          </View>
        ) : dynamic && noResults ? (
          <View style={[styles.notice, {gap: spacing, padding: spacing, borderRadius: touch ? 14 : s(20)}]}>
            <View style={styles.noticeCopy}>
              <Text accessibilityLiveRegion="polite" style={[styles.noticeTitle, {fontSize: touch ? 16 : s(24)}]}>{feedTitle}</Text>
              <Text style={[styles.help, {fontSize: smallTextSize}]}>{starter
                ? "Try again or choose a starter video below. These aren't live rankings."
                : "Try again or browse Popular for available videos."}</Text>
            </View>
            <View style={[styles.noticeActions, {gap: touch ? 8 : s(10)}]}>
              <PickerAction label={retryLabel} disabled={feed.loading} touch={touch} s={s} onPress={feed.refresh} />
              {!starter ? <PickerAction label="Browse Popular" touch={touch} s={s} primary onPress={() => setTab("popular")} /> : null}
            </View>
          </View>
        ) : dynamic ? (
          <View style={[styles.sectionRow, {gap: spacing}]}>
            <View style={styles.noticeCopy}>
              <Text style={[styles.help, {fontSize: smallTextSize}]}>{tab === "popular" ? "Most viewed from approved channels" : "Latest uploads from approved channels"}</Text>
              {feed.status === "stale" ? <Text accessibilityLiveRegion="polite" style={[styles.warning, {fontSize: smallTextSize}]}>Showing the last saved catalog.</Text> : null}
            </View>
            <Text style={[styles.resultCount, {fontSize: smallTextSize}]}>{cards.length} videos</Text>
            {retry ? <PickerAction label={retryLabel} disabled={feed.loading} touch={touch} s={s} onPress={feed.refresh} /> : null}
          </View>
        ) : tab === "selected" && !cards.length ? (
          <View style={[styles.emptyState, {gap: spacing, padding: spacing * 2}]}>
            <Text style={[styles.noticeTitle, {fontSize: touch ? 18 : s(26)}]}>No videos selected</Text>
            <Text style={[styles.help, styles.centerText, {fontSize: smallTextSize}]}>Browse videos and select a card to add it to your list.</Text>
            <PickerAction label="Browse Popular" touch={touch} s={s} primary onPress={() => setTab("popular")} />
          </View>
        ) : null}
        {starter ? <Text accessibilityRole="header" style={[styles.noticeTitle, {fontSize: touch ? 16 : s(24)}]}>Starter videos</Text> : null}
        {visibleCards.length ? <View style={[styles.grid, {gap: grid.gap}]}>
          {visibleCards.map(item => <PlaylistCard key={item.id} title={item.title} description={item.description}
            thumbnailUrl={item.thumbnailUrl} checked={draft.has(item.id)} onPress={item.onPress}
            cardWidth={grid.cardWidth} touch={touch} s={s} />)}
        </View> : null}
        {tab === "search" && searchable ? <YoutubeSearch picks={manual} isAdded={id => draft.has(id)} onToggle={toggleCard} onRemove={id => toggle(id)} /> : null}
      </ScrollView>
      {saveError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{saveError}</Text> : null}
      <View style={[styles.footer, {gap: spacing, paddingTop: spacing, marginTop: touch ? 4 : s(6)}]}>
        <View style={styles.selectionSummary}>
          <Text accessibilityLiveRegion="polite" style={[styles.count, {fontSize: touch ? 16 : s(24)}]}>{draft.size} selected</Text>
          {managing && hasChanges ? <Text style={[styles.warning, {fontSize: smallTextSize}]}>Unsaved changes</Text> : null}
        </View>
        <PickerAction label={managing ? "Save changes" : "Save playlists"} primary touch={touch} s={s}
          disabled={!draft.size || (managing && !hasChanges)} onPress={save} />
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  action: {alignItems: "center", justifyContent: "center", flexShrink: 0, borderWidth: 2,
    borderColor: colors.white20, backgroundColor: colors.panel2},
  actionPrimary: {backgroundColor: colors.coral, borderColor: colors.coral},
  actionDisabled: {backgroundColor: colors.panel2, borderColor: colors.white10},
  actionFocused: {borderColor: colors.offWhite},
  actionText: {color: colors.offWhite, fontWeight: "700", textAlign: "center"},
  actionPrimaryText: {color: colors.navy},
  actionDisabledText: {color: colors.muted},
  header: {flexDirection: "row", alignItems: "center", flexShrink: 0},
  headerCopy: {flex: 1, minWidth: 0, gap: 3},
  title: {color: colors.offWhite, fontWeight: "800"},
  gridScroll: {flex: 1, minHeight: 0},
  grid: {flexDirection: "row", flexWrap: "wrap", alignContent: "flex-start"},
  card: {flexGrow: 0, flexShrink: 0, borderWidth: 2},
  cardPressed: {opacity: 0.9},
  cardInner: {minWidth: 0},
  thumbWrap: {width: "100%", aspectRatio: 16 / 9, overflow: "hidden", backgroundColor: colors.panel2},
  thumb: {width: "100%", height: "100%"},
  thumbEmpty: {alignItems: "center", justifyContent: "center", padding: 6},
  check: {position: "absolute", backgroundColor: colors.scrim, borderColor: colors.offWhite, borderWidth: 1.5,
    alignItems: "center", justifyContent: "center"},
  checkSelected: {backgroundColor: colors.coral, borderColor: colors.coral},
  tabs: {flexDirection: "row", flexShrink: 0, backgroundColor: colors.panel, borderRadius: 15, borderWidth: 1, borderColor: colors.white10},
  tab: {flex: 1, minWidth: 0, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center"},
  tabSelected: {backgroundColor: colors.coral, borderColor: colors.coral},
  tabFocused: {borderColor: colors.offWhite},
  tabPressed: {opacity: 0.85},
  tabText: {color: colors.muted, fontWeight: "700", textAlign: "center"},
  tabTextSelected: {color: colors.navy},
  sectionRow: {flexDirection: "row", alignItems: "center", flexWrap: "wrap"},
  notice: {flexDirection: "row", flexWrap: "wrap", alignItems: "center", backgroundColor: colors.panel,
    borderWidth: 1, borderColor: colors.white10},
  noticeCopy: {flexGrow: 1, flexShrink: 1, flexBasis: 180, gap: 4},
  noticeTitle: {color: colors.offWhite, fontWeight: "700"},
  noticeActions: {flexDirection: "row", flexWrap: "wrap", alignItems: "center"},
  emptyState: {flex: 1, alignItems: "center", justifyContent: "center", minHeight: 130},
  centerText: {textAlign: "center"},
  help: {color: colors.muted, fontWeight: "500", flexShrink: 1},
  resultCount: {color: colors.muted, fontWeight: "600", flexShrink: 0},
  warning: {color: colors.amber, fontWeight: "500"},
  error: {color: colors.dangerText, fontSize: 13},
  cardTitle: {color: colors.offWhite, fontWeight: "700"},
  cardSub: {color: colors.muted, fontWeight: "500"},
  footer: {flexDirection: "row", justifyContent: "space-between", alignItems: "center", flexShrink: 0,
    borderTopWidth: 1, borderTopColor: colors.white10},
  selectionSummary: {flex: 1, minWidth: 0, gap: 3},
  count: {color: colors.offWhite, fontWeight: "700"},
});
