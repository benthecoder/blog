import { describe, expect, it } from "vitest";
import { assembleSundayItems, sundayDraftMarkdown } from "./curiusSunday";

describe("sunday draft assembly", () => {
  it("puts his thought under the matching save and quotes his highlights", () => {
    const items = assembleSundayItems(
      [
        {
          url: "https://www.anthropic.com/research/migrating-api-to-rust",
          title: "migrating our messages api to rust",
          createdAt: "2026-11-26T18:00:00.000Z",
          highlights: [
            "Verification is the new bottleneck. The main constraint now is how quickly you can verify results.",
          ],
          notes: ["rewrite only the slow parts"],
          comments: [],
        },
      ],
      [
        {
          content: "- verification is the new bottleneck.",
          link: "https://anthropic.com/research/migrating-api-to-rust",
          linkTitle: "migrating our messages api to rust",
          createdAt: "2026-11-26T20:00:00.000Z",
        },
      ]
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.excerpts[0]).toBe("Verification is the new bottleneck.");
    expect(items[0]?.takes).toEqual([
      "- verification is the new bottleneck.",
      "rewrite only the slow parts",
    ]);
    const markdown = sundayDraftMarkdown(items);
    expect(markdown).toContain(
      "- [migrating our messages api to rust](https://www.anthropic.com/research/migrating-api-to-rust)"
    );
    expect(markdown).toContain("  > Verification is the new bottleneck.");
    expect(markdown).toContain("  - - verification is the new bottleneck.");
    expect(markdown).toContain("  - rewrite only the slow parts");
    expect(markdown).not.toContain("this week I");
    expect(markdown).not.toContain("<!--");
  });

  it("keeps a thought whose link was not also a curius save", () => {
    const items = assembleSundayItems(
      [],
      [
        {
          content: "worth coming back to",
          link: "https://example.com/essay",
          linkTitle: "an essay",
          createdAt: "2026-11-27T18:00:00.000Z",
        },
      ]
    );
    expect(items).toEqual([
      {
        url: "https://example.com/essay",
        title: "an essay",
        excerpts: [],
        takes: ["worth coming back to"],
      },
    ]);
  });

  it("does not invent takes or an introduction", () => {
    const markdown = sundayDraftMarkdown(
      assembleSundayItems(
        [
          {
            url: "https://a.com",
            title: "A",
            createdAt: "2026-11-23T18:00:00.000Z",
            highlights: [],
            notes: [],
            comments: [],
          },
        ],
        []
      )
    );
    expect(markdown).toBe("- [A](https://a.com)\n");
    expect(markdown).not.toMatch(/take:/i);
  });
});
