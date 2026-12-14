import { describe, expect, it } from "vitest";
import { extractWikiCards } from "./cards";

describe("extractWikiCards", () => {
  it("returns empty cards and untouched body when no cards section exists", () => {
    const md = "# Tea\n\nCamellia sinensis.\n";
    expect(extractWikiCards(md, "tea", "Tea")).toEqual({
      cards: [],
      bodyWithoutCards: md,
    });
  });

  it("parses single-line and multi-line Q/A pairs and strips the cards section", () => {
    const md = [
      "Camellia sinensis is the tea plant.",
      "",
      "## cards",
      "",
      "Q: What species do all true teas come from?",
      "A: Camellia sinensis.",
      "",
      "Q: What distinguishes oolong from green tea?",
      "A: Partial oxidation.",
      "Green tea is fixed before oxidation begins.",
      "",
      "## references",
      "",
      "- book note",
    ].join("\n");

    const { cards, bodyWithoutCards } = extractWikiCards(md, "tea", "Tea");
    expect(cards).toEqual([
      {
        id: "tea#1",
        slug: "tea",
        pageTitle: "Tea",
        question: "What species do all true teas come from?",
        answer: "Camellia sinensis.",
      },
      {
        id: "tea#2",
        slug: "tea",
        pageTitle: "Tea",
        question: "What distinguishes oolong from green tea?",
        answer:
          "Partial oxidation.\nGreen tea is fixed before oxidation begins.",
      },
    ]);
    expect(bodyWithoutCards).toContain("Camellia sinensis is the tea plant.");
    expect(bodyWithoutCards).toContain("## references");
    expect(bodyWithoutCards).not.toContain("## cards");
    expect(bodyWithoutCards).not.toContain("Q:");
  });

  it("ignores incomplete questions without answers", () => {
    const md =
      "## flashcards\n\nQ: Unanswered question?\n\nQ: Answered?\nA: Yes.";
    const { cards } = extractWikiCards(md, "notes", "Notes");
    expect(cards).toHaveLength(1);
    expect(cards[0]?.question).toBe("Answered?");
  });
});
