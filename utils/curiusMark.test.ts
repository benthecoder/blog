import { expect, it } from "vitest";
import { markSpans } from "./curiusMark";

it("marks word-start prefixes and leaves substring hits alone", () => {
  const rust = markSpans(
    "Migrating our Messages API to Rust — Braintrust",
    "rust"
  );
  expect(rust.filter((span) => span.match).map((span) => span.text)).toEqual([
    "Rust",
  ]);
  const anthro = markSpans(
    "Migrating our Messages API to Rust — Anthropic",
    "anthro"
  );
  expect(anthro.filter((span) => span.match).map((span) => span.text)).toEqual([
    "Anthropic",
  ]);
});

it("marks a phrase's tokens in a highlight", () => {
  const spans = markSpans("Verification is the new bottleneck", "verification");
  expect(spans[0]).toEqual({ text: "Verification", match: true });
  expect(
    spans
      .slice(1)
      .every(
        (span) =>
          !span.match || span.text.toLowerCase().startsWith("verification")
      )
  ).toBe(true);
});
