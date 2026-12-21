import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseInline, parsePolicy } from "./policyMarkdown";
import { PRIVACY_MARKDOWN, TERMS_MARKDOWN } from "./policyText.generated";

const repo = join(__dirname, "..", "..", "..", "..");

describe("bundled policies", () => {
  it("match PRIVACY.md and TERMS.md (run `pnpm --filter tv sync:policies`)", () => {
    expect(PRIVACY_MARKDOWN).toBe(readFileSync(join(repo, "PRIVACY.md"), "utf8"));
    expect(TERMS_MARKDOWN).toBe(readFileSync(join(repo, "TERMS.md"), "utf8"));
  });

  it("no longer mention a parent PIN", () => {
    expect(PRIVACY_MARKDOWN).not.toMatch(/\bPINs?\b/);
    expect(TERMS_MARKDOWN).not.toMatch(/\bPINs?\b/);
  });
});

describe("parsePolicy", () => {
  it("reads titles, headings, paragraphs and bullets", () => {
    const blocks = parsePolicy(
      "# Policy\n\nFirst line\nwraps here.\n\n## Data\n\n- one;\n- two\n  continues.\n",
    );
    expect(blocks).toEqual([
      { kind: "title", text: "Policy" },
      { kind: "paragraph", inline: [{ text: "First line wraps here." }] },
      { kind: "heading", text: "Data" },
      { kind: "bullet", inline: [{ text: "one;" }] },
      { kind: "bullet", inline: [{ text: "two continues." }] },
    ]);
  });

  it("keeps a trailing double space as a line break", () => {
    expect(parsePolicy("Danilo Zabala II  \ndczii@live.com")).toEqual([
      { kind: "paragraph", inline: [{ text: "Danilo Zabala II\ndczii@live.com" }] },
    ]);
  });

  it("parses the shipped privacy policy", () => {
    const blocks = parsePolicy(PRIVACY_MARKDOWN);
    expect(blocks[0]).toEqual({ kind: "title", text: "LittlePlay Privacy Policy" });
    expect(blocks).toContainEqual({ kind: "heading", text: "Optional usage sharing" });
  });
});

describe("parseInline", () => {
  it("splits bold runs and links", () => {
    expect(parseInline("See **Parent Settings** and the [Terms of Use](TERMS.md).")).toEqual([
      { text: "See " },
      { text: "Parent Settings", bold: true },
      { text: " and the " },
      { text: "Terms of Use", href: "TERMS.md" },
      { text: "." },
    ]);
  });
});
