import { expect, it } from "vitest";
import { matchesZenQuery, zenKeyAction, type ZenKeyState } from "./zen";

const base: ZenKeyState = {
  key: "z",
  defaultPrevented: false,
  repeat: false,
  composing: false,
  modified: false,
  blocked: false,
  available: true,
  zen: false,
};

it("z toggles, Escape only leaves", () => {
  expect(zenKeyAction(base)).toBe("toggle");
  expect(zenKeyAction({ ...base, key: "Z" })).toBe("toggle");
  expect(zenKeyAction({ ...base, key: "Escape" })).toBeNull();
  expect(zenKeyAction({ ...base, key: "Escape", zen: true })).toBe("exit");
  expect(zenKeyAction({ ...base, key: "x" })).toBeNull();
});

it("ignores handled, held, modified, blocked and off-post presses", () => {
  for (const override of [
    { defaultPrevented: true },
    { repeat: true },
    { composing: true },
    { modified: true },
    { blocked: true },
    { available: false },
  ]) {
    expect(zenKeyAction({ ...base, ...override })).toBeNull();
    expect(
      zenKeyAction({ ...base, ...override, key: "Escape", zen: true })
    ).toBeNull();
  }
});

it("the palette finds zen mode by the start of its name", () => {
  for (const typed of ["z", "ZE", " zen", "zen m", "zen mode"]) {
    expect(matchesZenQuery(typed)).toBe(true);
  }
  for (const typed of ["", "  ", "mode", "zens", "ask"]) {
    expect(matchesZenQuery(typed)).toBe(false);
  }
});
