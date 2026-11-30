import { expect, it } from "vitest";
import { quietThoughtNote } from "./curiusNote";

it("drops leading list marks and keeps a short thought intact", () => {
  expect(quietThoughtNote("- verification is the new bottleneck.")).toBe(
    "verification is the new bottleneck."
  );
});

it("shortens a long thought on a word boundary", () => {
  const note = quietThoughtNote(
    "- verification is the new bottleneck. the main constraint now is how quickly you can verify results. ambition scales with verifiability. - if tests or formal verification are insufficient, shadowing prod becomes the true test",
    80
  );
  expect(note.endsWith("…")).toBe(true);
  expect(note.length).toBeLessThanOrEqual(81);
  expect(note.startsWith("verification is the new bottleneck.")).toBe(true);
  expect(note).not.toContain("- ");
});
