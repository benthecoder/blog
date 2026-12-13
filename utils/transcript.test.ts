import { describe, expect, it } from "vitest";
import rawTranscript from "@/data/transcript.json";
import {
  courseRecordsInTranscript,
  currentTermOf,
  formatGpa,
  formatPhase,
  formatShortDate,
  gradeLabel,
  transcriptSchema,
} from "@/lib/transcript";

describe("registrar transcript schema and helpers", () => {
  it("parses the bundled registrar transcript snapshot cleanly", () => {
    const doc = transcriptSchema.parse(rawTranscript);
    expect(doc.current_term).toBe("2027-spring");
    expect(doc.terms.length).toBeGreaterThanOrEqual(2);
    const current = currentTermOf(doc);
    expect(current?.term).toBe("2027-spring");
    expect(current?.courses.map((c) => c.id)).toEqual([
      "stat110",
      "yale-rlst145",
    ]);
  });

  it("rejects malformed transcript payloads at the boundary", () => {
    expect(() =>
      transcriptSchema.parse({
        schema_version: 1,
        generated_at: "2026-12-13T12:00:00-05:00",
        as_of: "2026-12-13",
        timezone: "America/New_York",
        current_term: null,
        terms: [],
      })
    ).toThrow();

    expect(() =>
      transcriptSchema.parse({
        ...rawTranscript,
        terms: [{ ...rawTranscript.terms[0], phase: "bogus" }],
      })
    ).toThrow();
  });

  it("finds course records across terms and formats labels", () => {
    const doc = transcriptSchema.parse(rawTranscript);
    const stat110 = courseRecordsInTranscript(doc, "stat110");
    expect(stat110.length).toBe(2);
    expect(gradeLabel(stat110[0].course)).toBe("upcoming");
    expect(gradeLabel(stat110[1].course)).toBe("W");
    expect(formatGpa(null)).toBe("—");
    expect(formatGpa(3.7)).toBe("3.70");
    expect(formatPhase("add_drop")).toBe("add/drop open");
    expect(formatShortDate("2027-01-11")).toBe("jan 11");
  });
});
