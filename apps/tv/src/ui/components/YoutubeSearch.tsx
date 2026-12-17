import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  FlatList,
  Image,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { AllowlistEntry } from "@littleplay/core";
import { findShowCards, type ShowCard } from "../../phone/linkHandler";
import { createPhoneCatalog } from "../../phone/youtubeCatalog";
import { colors } from "../../theme/tokens";
import { TouchButton } from "./TouchButton";

type Props = {
  /** Staged YouTube picks, shown under the search bar. */
  picks: AllowlistEntry[];
  isAdded: (id: string) => boolean;
  onToggle: (card: ShowCard) => void;
  onRemove: (id: string) => void;
};

function smallThumb(url: string | null): string | null {
  return url ? url.replace("/hqdefault.jpg", "/mqdefault.jpg") : null;
}

/**
 * Phone and tablet version of the QR page's search: type a show name or paste
 * a video, playlist or channel link, then add results from a sheet.
 */
export function YoutubeSearch({ picks, isAdded, onToggle, onRemove }: Props) {
  const catalog = useMemo(() => createPhoneCatalog(), []);
  const reducedMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState("");
  const [inputError, setInputError] = useState("");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [cards, setCards] = useState<ShowCard[]>([]);
  const [status, setStatus] = useState("");
  const [nextToken, setNextToken] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const generation = useRef(0);

  async function run(q: string, pageToken: string | null) {
    const ticket = ++generation.current;
    if (pageToken) {
      setLoadingMore(true);
    } else {
      setCards([]);
      setNextToken(null);
      setStatus("Looking…");
    }
    try {
      const found = await findShowCards(q, pageToken, { catalog });
      if (ticket !== generation.current) return;
      const page = found.payload.cards ?? [];
      if (found.status >= 400 || (found.payload.error && page.length === 0)) {
        setStatus(found.payload.error || "Could not look that up.");
        setNextToken(null);
        return;
      }
      setNextToken(found.payload.nextPageToken ?? null);
      setStatus(page.length || pageToken ? "" : "No shows found.");
      setCards((prev) => {
        if (!pageToken) return page;
        const seen = new Set(prev.map((card) => card.id));
        return [...prev, ...page.filter((card) => !seen.has(card.id))];
      });
    } catch {
      if (ticket === generation.current) {
        setStatus("Could not reach YouTube. Check the connection and try again.");
      }
    } finally {
      if (ticket === generation.current) setLoadingMore(false);
    }
  }

  function find() {
    const q = text.trim();
    if (!q) {
      setInputError("Type a show name or paste a YouTube link.");
      return;
    }
    Keyboard.dismiss();
    setInputError("");
    setQuery(q);
    setOpen(true);
    void run(q, null);
  }

  function close() {
    generation.current += 1;
    setLoadingMore(false);
    setOpen(false);
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Add from YouTube</Text>
      <View style={styles.searchRow}>
        <View style={styles.field}>
          <TextInput
            value={text}
            onChangeText={(next) => {
              setText(next);
              if (inputError) setInputError("");
            }}
            onSubmitEditing={find}
            placeholder="Search YouTube or paste a link"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search YouTube or paste a link"
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            selectionColor={colors.coral}
            style={styles.input}
          />
          {text ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
              onPress={() => {
                setText("");
                setInputError("");
              }}
              style={styles.clear}
            >
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          ) : null}
        </View>
        <TouchButton label="Find" primary onPress={find} />
      </View>
      {inputError ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>{inputError}</Text>
      ) : null}
      {picks.length ? (
        <View style={styles.picks}>
          {picks.map((entry) => (
            <ShowRow
              key={entry.id}
              title={entry.title}
              kind={entry.kind}
              thumbnailUrl={entry.thumbnailUrl}
              action={
                <TouchButton
                  label={`Remove ${entry.title}`}
                  text="Remove"
                  onPress={() => onRemove(entry.id)}
                />
              }
            />
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>
          Videos and playlists you add appear here. Only what you add will play.
        </Text>
      )}

      <Modal
        visible={open}
        transparent
        statusBarTranslucent
        animationType={reducedMotion ? "fade" : "slide"}
        supportedOrientations={["landscape", "portrait"]}
        onRequestClose={close}
      >
        <View style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close search results"
            onPress={close}
          />
          <View
            accessibilityViewIsModal
            style={[
              styles.sheet,
              {
                height: Math.min(height - insets.top - 12, 680),
                paddingBottom: insets.bottom + 12,
                paddingLeft: Math.max(16, insets.left),
                paddingRight: Math.max(16, insets.right),
              },
            ]}
          >
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleWrap}>
                <Text style={styles.kind}>SEARCH</Text>
                <Text accessibilityRole="header" numberOfLines={1} style={styles.sheetTitle}>
                  {query}
                </Text>
              </View>
              <TouchButton label="Done" onPress={close} />
            </View>
            {status ? (
              <Text accessibilityLiveRegion="polite" style={styles.status}>{status}</Text>
            ) : null}
            <FlatList
              data={cards}
              keyExtractor={(card) => card.id}
              style={styles.list}
              contentContainerStyle={styles.listBody}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const added = isAdded(item.id);
                return (
                  <ShowRow
                    title={item.title || item.id}
                    kind={item.kind}
                    detail={item.detail}
                    thumbnailUrl={item.thumbnailUrl}
                    action={
                      <TouchButton
                        label={added ? `Remove ${item.title}` : `Add ${item.title}`}
                        text={added ? "Added ✓" : "Add"}
                        primary={!added}
                        onPress={() => onToggle(item)}
                      />
                    }
                  />
                );
              }}
              ListFooterComponent={
                nextToken ? (
                  <TouchButton
                    label={loadingMore ? "Loading…" : "Show 20 more"}
                    disabled={loadingMore}
                    onPress={() => {
                      void run(query, nextToken);
                    }}
                  />
                ) : null
              }
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ShowRow({ title, kind, detail, thumbnailUrl, action }: {
  title: string;
  kind: AllowlistEntry["kind"];
  detail?: string | null;
  thumbnailUrl: string | null;
  action: ReactNode;
}) {
  const thumb = smallThumb(thumbnailUrl);
  return (
    <View style={styles.row}>
      {thumb ? (
        <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" />
      ) : (
        <View style={[styles.thumb, styles.thumbEmpty]} />
      )}
      <View style={styles.copy}>
        <Text style={styles.kind}>{kind === "Playlist" ? "PLAYLIST" : "VIDEO"}</Text>
        <Text style={styles.title} numberOfLines={2}>{title}</Text>
        {detail ? <Text style={styles.detail} numberOfLines={2}>{detail}</Text> : null}
      </View>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.panel,
    borderColor: colors.white10,
    borderWidth: 1,
    borderRadius: 20,
    padding: 16,
    gap: 12,
  },
  heading: { color: colors.offWhite, fontSize: 17, fontWeight: "700" },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  field: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.navy,
    borderColor: colors.white20,
    borderWidth: 1,
    borderRadius: 12,
    paddingLeft: 14,
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: colors.offWhite,
    fontSize: 16,
    paddingVertical: 10,
  },
  clear: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  clearText: { color: colors.muted, fontSize: 24, lineHeight: 26 },
  error: { color: colors.amber, fontSize: 14 },
  hint: { color: colors.muted, fontSize: 14 },
  picks: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderColor: colors.white10,
  },
  thumb: {
    width: 96,
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: colors.panel2,
  },
  thumbEmpty: { opacity: 0.5 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  kind: { color: colors.muted, fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  title: { color: colors.offWhite, fontSize: 15, fontWeight: "600" },
  detail: { color: colors.amber, fontSize: 13 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: colors.scrim,
  },
  sheet: {
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    backgroundColor: colors.panel,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderColor: colors.white10,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 12,
    gap: 8,
  },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  sheetTitleWrap: { flex: 1, minWidth: 0 },
  sheetTitle: { color: colors.offWhite, fontSize: 20, fontWeight: "700" },
  status: { color: colors.muted, fontSize: 14 },
  list: { flex: 1 },
  listBody: { paddingBottom: 12, gap: 4 },
});
