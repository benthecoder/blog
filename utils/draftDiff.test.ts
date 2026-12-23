import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import DraftDiffView from "@/app/admin/edit/[slug]/DraftDiffView";
import { changeSummary, draftDiff } from "./draftDiff";

const saved = `---
title: On evals
tags: ai
---

Eval sets drift over time. The judge model matters a lot.

Second paragraph stays.`;

const draft = `---
title: On evals and judges
tags: ai
---

Eval sets drift slowly over time. The judge model matters enormously.

Second paragraph stays.

A new closing line.`;

describe("draftDiff", () => {
  it("marks replaced, inserted and appended words against the saved version", () => {
    const diff = draftDiff(saved, draft);
    expect(diff.runs.filter((run) => run.kind !== "same")).toEqual([
      { kind: "added", text: " and judges" },
      { kind: "added", text: "slowly " },
      { kind: "removed", text: "a lot" },
      { kind: "added", text: "enormously" },
      { kind: "added", text: "\n\nA new closing line." },
    ]);
    expect(diff.removed).toBe(2);
    expect(diff.added).toBe(8);
    expect(changeSummary(diff)).toBe("+8 words · −2 words");
  });

  it("returns one unchanged run when nothing changed", () => {
    expect(draftDiff(saved, saved)).toEqual({
      runs: [{ kind: "same", text: saved }],
      removed: 0,
      added: 0,
    });
  });

  it("reports whitespace-only edits without a word count", () => {
    const diff = draftDiff("one two", "one  two\n");
    expect(diff.added + diff.removed).toBe(0);
    expect(changeSummary(diff)).toBe("only whitespace changed");
  });

  it("uses the singular for a one-word change", () => {
    expect(changeSummary(draftDiff("a b", "a b c"))).toBe("+1 word");
    expect(changeSummary(draftDiff("a b c", "a b"))).toBe("−1 word");
  });

  it("rebuilds both versions from the runs, for any pair of drafts", () => {
    const text = fc.oneof(
      fc.string({ maxLength: 200 }),
      fc
        .array(
          fc.constantFrom(
            "the ",
            "judge ",
            "model\n",
            "\n\n",
            "evals, ",
            "**bold** ",
            "![img](/a.png)",
            "—"
          ),
          { maxLength: 40 }
        )
        .map((parts) => parts.join(""))
    );
    fc.assert(
      fc.property(text, text, (before, after) => {
        const { runs } = draftDiff(before, after);
        const old = runs
          .filter((run) => run.kind !== "added")
          .map((run) => run.text)
          .join("");
        const next = runs
          .filter((run) => run.kind !== "removed")
          .map((run) => run.text)
          .join("");
        expect(old).toBe(before);
        expect(next).toBe(after);
        const kinds = runs.map((run) => run.kind);
        expect(kinds.slice(1).filter((kind, i) => kind === kinds[i])).toEqual(
          []
        );
      })
    );
  });
});

describe("DraftDiffView", () => {
  it("renders deletions struck through and additions underlined", () => {
    const html = renderToStaticMarkup(
      createElement(DraftDiffView, { saved, draft })
    );
    expect(html).toContain("changes since last save");
    expect(html).toContain("+8 words · −2 words");
    expect(html).toMatch(/<del[^>]*>a lot<\/del>/);
    expect(html).toMatch(/<ins[^>]*>slowly<\/ins>/);
    expect(html).toContain("Second paragraph stays.");
  });
});
