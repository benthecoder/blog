import { expect, it } from "vitest";
import EssaysPage from "@/app/(sidebar)/essays/page";
import EssayPage from "@/app/(sidebar)/essays/[slug]/page";
import { GET as essayFeed } from "@/app/(sidebar)/essays/rss.xml/route";

it("consolidates retired essay routes into posts and preserves old entry links", async () => {
  await expect(
    Promise.resolve().then(() => EssaysPage())
  ).rejects.toMatchObject({
    digest: expect.stringContaining("/posts?view=essay;308;"),
  });
  await expect(
    EssayPage({ params: Promise.resolve({ slug: "feelgood" }) })
  ).rejects.toMatchObject({
    digest: expect.stringContaining("/posts/feelgood;308;"),
  });
  await expect(Promise.resolve().then(() => essayFeed())).rejects.toMatchObject(
    { digest: expect.stringContaining("/rss.xml;308;") }
  );
});
