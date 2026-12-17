import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  draftRecoveryKey,
  readDraftBackup,
  writeDraftBackup,
  removeDraftBackup,
} from "./draftRecovery";

const backup = {
  markdown: "a sentence worth keeping",
  date: "Oct 6, 2026",
  timestamp: 1234,
};
let entries: Map<string, string>;
beforeEach(() => {
  entries = new Map();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => entries.get(key) ?? null,
      setItem: (key: string, value: string) => entries.set(key, value),
      removeItem: (key: string) => entries.delete(key),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("writing recovery", () => {
  it("keeps new posts on different days independently", () => {
    const first = draftRecoveryKey("new", "2026-10-06");
    const second = draftRecoveryKey("new", "2026-10-07");
    writeDraftBackup(first, backup);
    writeDraftBackup(second, { ...backup, markdown: "tomorrow" });
    removeDraftBackup(second);
    expect(readDraftBackup(first)).toEqual(backup);
    expect(readDraftBackup(second)).toBeNull();
    expect(draftRecoveryKey("noise", null)).toBe("draft-noise");
  });
  it.each([
    "{broken",
    "null",
    "[]",
    JSON.stringify({ ...backup, markdown: 2 }),
    JSON.stringify({ ...backup, timestamp: -1 }),
    JSON.stringify({ ...backup, timestamp: 1e20 }),
  ])("ignores invalid browser data: %s", (raw) => {
    entries.set("draft", raw);
    expect(readDraftBackup("draft")).toBeNull();
    expect(entries.get("draft")).toBe(raw);
  });
  it("survives storage access being denied, including the getter", () => {
    vi.stubGlobal("window", {
      get localStorage() {
        throw new Error("denied");
      },
    });
    expect(readDraftBackup("draft")).toBeNull();
    expect(writeDraftBackup("draft", backup)).toBe(false);
    expect(() => removeDraftBackup("draft")).not.toThrow();
  });
  it("reports quota failures without deleting the existing copy", () => {
    entries.set("draft", JSON.stringify(backup));
    window.localStorage.setItem = () => {
      throw new Error("quota");
    };
    expect(writeDraftBackup("draft", { ...backup, markdown: "newer" })).toBe(
      false
    );
    expect(readDraftBackup("draft")).toEqual(backup);
  });

  it("matches a reference map across arbitrary write/remove/corrupt sequences", () => {
    const keyArb = fc.constantFrom(
      draftRecoveryKey("new", "2026-12-14"),
      draftRecoveryKey("new", "2026-12-15"),
      draftRecoveryKey("essay-slug", null)
    );
    const cmdArb = fc.oneof(
      fc.record({
        kind: fc.constant("write" as const),
        key: keyArb,
        markdown: fc.string({ maxLength: 120 }),
        date: fc.string({ maxLength: 20 }),
        timestamp: fc.integer({ min: 0, max: 1e12 }),
      }),
      fc.record({ kind: fc.constant("remove" as const), key: keyArb }),
      fc.record({
        kind: fc.constant("corrupt" as const),
        key: keyArb,
        raw: fc.constantFrom("{bad", "null", "[]", '{"markdown": 42}'),
      })
    );

    fc.assert(
      fc.property(fc.array(cmdArb, { maxLength: 30 }), (commands) => {
        entries.clear();
        const model = new Map<
          string,
          { markdown: string; date: string; timestamp: number } | null
        >();
        for (const cmd of commands) {
          let writeOk = true;
          if (cmd.kind === "write") {
            const payload = {
              markdown: cmd.markdown,
              date: cmd.date,
              timestamp: cmd.timestamp,
            };
            writeOk = writeDraftBackup(cmd.key, payload);
            model.set(cmd.key, payload);
          } else if (cmd.kind === "remove") {
            removeDraftBackup(cmd.key);
            model.set(cmd.key, null);
          } else {
            entries.set(cmd.key, cmd.raw);
            model.set(cmd.key, null);
          }
          expect(writeOk).toBe(true);
          expect(readDraftBackup(cmd.key)).toEqual(model.get(cmd.key) ?? null);
        }
      })
    );
  });
});
