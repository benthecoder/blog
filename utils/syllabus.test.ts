import { describe, expect, it } from "vitest";
import rawSyllabus from "@/data/syllabus.json";
import { formatSessionDate, syllabusSchema } from "@/lib/syllabus";

describe("syllabus schema and helpers", () => {
  it("parses the bundled data/syllabus.json cleanly", () => {
    const parsed = syllabusSchema.parse(rawSyllabus);
    expect(parsed.courses.length).toBeGreaterThan(0);
    expect(parsed.courses.map((c) => c.title)).toEqual([
      "RLHF Book",
      "Deep Learning Alchemy",
    ]);
    expect(parsed.sessions).toEqual([]);
  });

  it("rejects malformed syllabus payloads at the boundary", () => {
    expect(() =>
      syllabusSchema.parse({
        courses: [{ title: "Missing url" }],
      })
    ).toThrow();

    expect(() =>
      syllabusSchema.parse({
        courses: [{ title: "Bad url", url: "not-a-url" }],
      })
    ).toThrow();

    expect(() =>
      syllabusSchema.parse({
        courses: [],
        sessions: [{ date: "not-a-date", title: "Session" }],
      })
    ).toThrow();
  });

  it("formats ISO session dates into lowercase month and day", () => {
    expect(formatSessionDate("2027-01-03")).toBe("jan 3");
    expect(formatSessionDate("2027-10-18")).toBe("oct 18");
  });
});
