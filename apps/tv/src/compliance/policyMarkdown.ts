/** A run of text in a policy paragraph. `href` marks a link. */
export type Inline = { text: string; bold?: boolean; href?: string };

export type PolicyBlock =
  | { kind: "title"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; inline: Inline[] }
  | { kind: "bullet"; inline: Inline[] };

/**
 * Reads the small Markdown subset PRIVACY.md and TERMS.md use: `#` and `##`
 * headings, paragraphs, `-` bullets, `**bold**`, `[links](url)` and a
 * trailing double space as a line break.
 */
export function parsePolicy(markdown: string): PolicyBlock[] {
  const blocks: PolicyBlock[] = [];
  let lines: string[] = [];
  let bullet = false;

  const flush = () => {
    if (lines.length === 0) return;
    let text = "";
    lines.forEach((line, i) => {
      text += line.trim();
      if (i < lines.length - 1) text += / {2,}$/.test(line) ? "\n" : " ";
    });
    blocks.push({ kind: bullet ? "bullet" : "paragraph", inline: parseInline(text) });
    lines = [];
    bullet = false;
  };

  for (const line of markdown.split("\n")) {
    if (line.startsWith("# ")) {
      flush();
      blocks.push({ kind: "title", text: line.slice(2).trim() });
    } else if (line.startsWith("## ")) {
      flush();
      blocks.push({ kind: "heading", text: line.slice(3).trim() });
    } else if (line.trim() === "") {
      flush();
    } else if (line.startsWith("- ")) {
      flush();
      bullet = true;
      lines.push(line.slice(2));
    } else {
      lines.push(line);
    }
  }
  flush();
  return blocks;
}

const INLINE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const match of text.matchAll(INLINE)) {
    const start = match.index ?? 0;
    if (start > at) out.push({ text: text.slice(at, start) });
    if (match[1] !== undefined) out.push({ text: match[1], bold: true });
    else out.push({ text: match[2]!, href: match[3]! });
    at = start + match[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
