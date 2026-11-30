import { expect, it } from "vitest";
import { firstPublicUrl, isBarePublicUrl } from "./tweetAttach";

it("reads a pasted url, even with wrapping punctuation or a www", () => {
  expect(
    firstPublicUrl("https://www.anthropic.com/research/migrating-api-to-rust")
  ).toBe("https://www.anthropic.com/research/migrating-api-to-rust");
  expect(
    firstPublicUrl("https://www.anthropic.com/research/migrating-api-to-rust.")
  ).toBe("https://www.anthropic.com/research/migrating-api-to-rust");
  expect(
    firstPublicUrl(
      "see https://anthropic.com/research/migrating-api-to-rust today"
    )
  ).toBe("https://anthropic.com/research/migrating-api-to-rust");
  expect(firstPublicUrl("http://localhost:3000")).toBeNull();
  expect(firstPublicUrl("not a link")).toBeNull();
});

it("treats a clipboard of just a url as a bare paste", () => {
  expect(
    isBarePublicUrl("https://maisonneuve.org/article/when-writers-drink")
  ).toBe(true);
  expect(
    isBarePublicUrl("https://maisonneuve.org/article/when-writers-drink.")
  ).toBe(true);
  expect(
    isBarePublicUrl(
      "still thinking https://maisonneuve.org/article/when-writers-drink"
    )
  ).toBe(false);
});
