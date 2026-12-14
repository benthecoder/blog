import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { getAllWikiCards } from "@/utils/wiki/wiki";
import { WikiReview } from "./WikiReview";

export const metadata: Metadata = pageMetadata({
  title: "wiki review",
  description: "flashcards from wiki notes",
  path: "/wiki/review",
});

export default async function WikiReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ slug?: string }>;
}) {
  const { slug } = await searchParams;
  const allCards = getAllWikiCards();
  const cards = slug ? allCards.filter((card) => card.slug === slug) : allCards;

  return (
    <div className="mx-auto max-w-[65ch]">
      <header className="mb-10 flex items-baseline justify-between gap-4">
        <h1 className="text-2xl font-bold tracking-tight text-primary">
          flashcards
        </h1>
        <Link
          href="/wiki"
          className="focus-ring text-sm text-meta hover:text-accent"
        >
          ← wiki
        </Link>
      </header>
      <WikiReview cards={cards} />
    </div>
  );
}
