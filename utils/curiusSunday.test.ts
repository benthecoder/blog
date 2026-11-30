import { describe, expect, it } from "vitest";
import { assembleSundayDraft, sundayDraftMarkdown } from "./curiusSunday";

describe("sunday draft assembly", () => {
  it("puts only his tweet under the link, never highlights or notes", () => {
    const draft = assembleSundayDraft([
      {
        content: "- verification is the new bottleneck.",
        link: "https://anthropic.com/research/migrating-api-to-rust",
        linkTitle: "migrating our messages api to rust",
        createdAt: "2026-11-26T20:00:00.000Z",
      },
    ]);
    expect(draft.links).toEqual([
      {
        url: "https://anthropic.com/research/migrating-api-to-rust",
        title: "migrating our messages api to rust",
        thoughts: ["- verification is the new bottleneck."],
      },
    ]);
    expect(draft.notes).toEqual([]);
    const markdown = sundayDraftMarkdown(draft);
    expect(markdown).toBe(
      "- [migrating our messages api to rust](https://anthropic.com/research/migrating-api-to-rust)\n  - verification is the new bottleneck.\n"
    );
    expect(markdown).not.toContain("  >");
    expect(markdown).not.toContain("this week I");
    expect(markdown).not.toContain("<!--");
  });

  it("groups two thoughts that point at the same link", () => {
    const draft = assembleSundayDraft([
      {
        content: "first look",
        link: "https://www.example.com/essay",
        linkTitle: "an essay",
        createdAt: "2026-11-24T18:00:00.000Z",
      },
      {
        content: "still thinking",
        link: "https://example.com/essay",
        createdAt: "2026-11-25T18:00:00.000Z",
      },
    ]);
    expect(draft.links).toHaveLength(1);
    expect(draft.links[0]?.thoughts).toEqual(["first look", "still thinking"]);
  });

  it("keeps unlinked thoughts as a later section, unchanged", () => {
    const draft = assembleSundayDraft([
      {
        content: "a loose thought\nwith a line break",
        createdAt: "2026-11-24T12:00:00.000Z",
      },
      {
        content: "worth coming back to",
        link: "https://example.com/essay",
        linkTitle: "an essay",
        createdAt: "2026-11-25T18:00:00.000Z",
      },
    ]);
    expect(draft.links).toHaveLength(1);
    expect(draft.notes).toEqual(["a loose thought\nwith a line break"]);
    expect(sundayDraftMarkdown(draft)).toBe(
      "- [an essay](https://example.com/essay)\n  worth coming back to\n\na loose thought\nwith a line break\n"
    );
  });

  it("does not invent links or an introduction when there are no thoughts", () => {
    const draft = assembleSundayDraft([]);
    expect(draft).toEqual({ links: [], notes: [] });
    expect(sundayDraftMarkdown(draft)).toBe("");
  });

  it("uses the url as the title when he did not save one", () => {
    const draft = assembleSundayDraft([
      {
        content: "note",
        link: "https://example.com/x",
        createdAt: "2026-11-23T18:00:00.000Z",
      },
    ]);
    expect(draft.links[0]?.title).toBe("https://example.com/x");
  });
});
