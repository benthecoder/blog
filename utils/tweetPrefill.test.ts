import { expect, it } from "vitest";
import {
  tweetComposePath,
  tweetLoginNext,
  tweetPrefillFrom,
} from "./tweetPrefill";

it("keeps a public url and title, and drops a local url", () => {
  expect(
    tweetPrefillFrom({
      url: "https://www.anthropic.com/research/migrating-api-to-rust",
      title: "Migrating our Messages API to Rust",
    })
  ).toEqual({
    url: "https://www.anthropic.com/research/migrating-api-to-rust",
    title: "Migrating our Messages API to Rust",
    body: "",
  });
  expect(tweetPrefillFrom({ url: "http://localhost:3000" }).url).toBe("");
});

it("carries the prefill through the sign-in redirect", () => {
  const prefill = tweetPrefillFrom({
    url: "https://maisonneuve.org/article/when-writers-drink",
    title: "When Writers Drink",
    body: "bullfights",
  });
  const next = tweetLoginNext(prefill);
  expect(next.startsWith("/admin/login?next=")).toBe(true);
  const path = decodeURIComponent(next.slice("/admin/login?next=".length));
  expect(path).toContain("/tweet?");
  expect(path).toContain("url=https%3A%2F%2Fmaisonneuve.org");
  expect(path).toContain("title=When+Writers+Drink");
  expect(path).toContain("body=bullfights");
});

it("builds a /tweet path from a curius link", () => {
  expect(
    tweetComposePath({
      url: "https://www.anthropic.com/research/migrating-api-to-rust",
      title: "Migrating our Messages API to Rust",
    })
  ).toBe(
    "/tweet?url=https%3A%2F%2Fwww.anthropic.com%2Fresearch%2Fmigrating-api-to-rust&title=Migrating+our+Messages+API+to+Rust"
  );
});
