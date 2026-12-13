import { describe, expect, it } from "vitest";
import { formatOf, matchesFormat, formatForLegacyTag } from "./formats";

describe("post formats", () => {
  it("defaults only date-named posts to journal and honors an explicit format", () => {
    expect(formatOf("241024", {})).toBe("journal");
    expect(formatOf("thoughts", {})).toBeUndefined();
    expect(formatOf("2023", {})).toBeUndefined();
    expect(formatOf("311225", { format: "essay" })).toBe("essay");
    expect(formatOf("thoughts", { format: "unknown" })).toBeUndefined();
  });

  it("keeps date-named essays in both views and supports named journals", () => {
    const essay = { slug: "311225", format: "essay" as const };
    expect(matchesFormat(essay, "journal")).toBe(true);
    expect(matchesFormat(essay, "essay")).toBe(true);
    expect(matchesFormat(essay, "book")).toBe(false);
    expect(matchesFormat({ slug: "trip", format: "journal" }, "journal")).toBe(
      true
    );
    expect(matchesFormat({ slug: "values", format: "essay" }, "journal")).toBe(
      false
    );
  });

  it("maps retired tag URLs while leaving topics and future wiki posts alone", () => {
    expect(formatForLegacyTag("book")).toBe("book");
    expect(formatForLegacyTag("listicles")).toBe("resource");
    expect(formatForLegacyTag("✰")).toBe("essay");
    expect(formatForLegacyTag("whatis")).toBeUndefined();
    expect(formatForLegacyTag("AI")).toBeUndefined();
  });
});
