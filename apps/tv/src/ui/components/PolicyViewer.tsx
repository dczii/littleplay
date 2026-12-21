import { useMemo, useRef, useState, type ReactNode } from "react";
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { parsePolicy, type Inline, type PolicyBlock } from "../../compliance/policyMarkdown";
import { PRIVACY_MARKDOWN, TERMS_MARKDOWN } from "../../compliance/policyText.generated";
import { colors, useLayout } from "../../theme/tokens";
import { TouchButton } from "./TouchButton";
import { TvButton } from "./TvButton";

export type PolicyKind = "privacy" | "terms";

const DOCS: Record<PolicyKind, string> = {
  privacy: PRIVACY_MARKDOWN,
  terms: TERMS_MARKDOWN,
};
/** Links between the two documents stay in the app. */
const IN_APP: Record<string, PolicyKind> = {
  "PRIVACY.md": "privacy",
  "TERMS.md": "terms",
};

/** LittlePlay's own privacy policy or terms, read inside the app with no browser. */
export function PolicyViewer({
  kind,
  onClose,
}: {
  kind: PolicyKind | null;
  onClose: () => void;
}) {
  if (!kind) return null;
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <PolicyPage key={kind} initial={kind} onClose={onClose} />
    </Modal>
  );
}

function PolicyPage({ initial, onClose }: { initial: PolicyKind; onClose: () => void }) {
  const [kind, setKind] = useState(initial);
  const blocks = useMemo(() => parsePolicy(DOCS[kind]), [kind]);
  const scroll = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { s } = useLayout();
  const tv = Platform.isTV;
  const type = tv
    ? { body: s(24), line: s(36), heading: s(30), title: s(44), gap: s(18), pad: s(64) }
    : { body: 16, line: 24, heading: 19, title: width >= 700 ? 28 : 24, gap: 14, pad: width >= 700 ? 32 : 16 };
  const title = blocks.find((block) => block.kind === "title");

  const follow = (href: string) => {
    const next = IN_APP[href];
    if (next) {
      setKind(next);
      scroll.current?.scrollTo({ y: 0, animated: false });
    } else {
      void Linking.openURL(href).catch(() => undefined);
    }
  };

  return (
    <View
      style={[
        styles.page,
        {
          paddingTop: Math.max(type.pad / 2, insets.top),
          paddingLeft: Math.max(type.pad, insets.left + 12),
          paddingRight: Math.max(type.pad, insets.right + 12),
        },
      ]}
    >
      <View style={[styles.column, styles.header, { gap: type.gap, paddingBottom: type.gap }]}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { fontSize: type.title, lineHeight: Math.round(type.title * 1.2) }]}
        >
          {title?.kind === "title" ? title.text : ""}
        </Text>
        {tv ? (
          <TvButton
            label="Done"
            variant="secondary"
            onPress={onClose}
            {...({ hasTVPreferredFocus: true } as object)}
          />
        ) : (
          <TouchButton label="Done" primary onPress={onClose} />
        )}
      </View>
      <ScrollView
        ref={scroll}
        style={styles.scroll}
        contentContainerStyle={[
          styles.column,
          { gap: type.gap, paddingTop: type.gap, paddingBottom: Math.max(type.pad, insets.bottom + 16) },
        ]}
      >
        {blocks.map((block, i) =>
          block.kind === "title" ? null : (
            <ReadBlock key={`${kind}-${i}`} tv={tv} pad={Math.round(type.gap * 0.6)}>
              <PolicyText block={block} type={type} onLink={follow} />
            </ReadBlock>
          ),
        )}
      </ScrollView>
    </View>
  );
}

/** On TV each block takes focus, so the remote can scroll through the text. */
function ReadBlock({ tv, pad, children }: { tv: boolean; pad: number; children: ReactNode }) {
  if (!tv) return <View>{children}</View>;
  return (
    <Pressable
      style={({ focused }) => [
        styles.tvBlock,
        { padding: pad, margin: -pad },
        focused && styles.tvBlockFocused,
      ]}
    >
      {children}
    </Pressable>
  );
}

function PolicyText({
  block,
  type,
  onLink,
}: {
  block: Exclude<PolicyBlock, { kind: "title" }>;
  type: { body: number; line: number; heading: number };
  onLink: (href: string) => void;
}) {
  if (block.kind === "heading") {
    return (
      <Text
        accessibilityRole="header"
        style={[styles.heading, { fontSize: type.heading, marginTop: type.body * 0.6 }]}
      >
        {block.text}
      </Text>
    );
  }
  const body = (
    <Text style={[styles.body, { fontSize: type.body, lineHeight: type.line }]}>
      {block.inline.map((run, i) => (
        <Run key={i} run={run} onLink={onLink} />
      ))}
    </Text>
  );
  if (block.kind === "paragraph") return body;
  return (
    <View style={styles.bullet}>
      <Text style={[styles.body, { fontSize: type.body, lineHeight: type.line }]}>•</Text>
      <View style={styles.bulletText}>{body}</View>
    </View>
  );
}

function Run({ run, onLink }: { run: Inline; onLink: (href: string) => void }) {
  if (run.href) {
    const href = run.href;
    return (
      <Text style={styles.link} accessibilityRole="link" onPress={() => onLink(href)}>
        {run.text}
      </Text>
    );
  }
  return <Text style={run.bold ? styles.bold : undefined}>{run.text}</Text>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.navy },
  column: { width: "100%", maxWidth: 760, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderColor: colors.white10,
  },
  title: { color: colors.offWhite, fontWeight: "700", flexShrink: 1 },
  scroll: { flex: 1 },
  heading: { color: colors.offWhite, fontWeight: "700" },
  body: { color: "#D9D6CF" },
  bold: { color: colors.offWhite, fontWeight: "700" },
  link: { color: colors.coral, textDecorationLine: "underline" },
  bullet: { flexDirection: "row", gap: 10 },
  bulletText: { flex: 1 },
  tvBlock: { borderRadius: 12, borderWidth: 2, borderColor: "transparent" },
  tvBlockFocused: { borderColor: colors.coral, backgroundColor: colors.panel },
});
