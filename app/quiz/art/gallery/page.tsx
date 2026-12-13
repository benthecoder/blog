import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { Gallery } from "../../Gallery";
import "../../quiz.css";
import { artDeck, artGroups } from "../artDeck";

export const metadata: Metadata = pageMetadata({
  title: "art gallery",
  description: `browse ${artDeck.length} public-domain works with museum notes`,
  path: "/quiz/art/gallery",
});

export default function ArtGalleryPage() {
  return (
    <main
      id="content"
      className="mx-auto w-full max-w-6xl px-4 pt-8 pb-32 lg:px-10 lg:pt-12"
    >
      <div className="mb-8 flex items-baseline gap-6">
        <h1 className="text-2xl font-bold text-primary">art quiz</h1>
        <nav aria-label="Art quiz sections" className="flex gap-4 text-sm">
          <Link
            href="/quiz/art"
            className="focus-ring text-muted hover:text-accent"
          >
            quiz
          </Link>
          <span aria-current="page" className="text-primary">
            gallery
          </span>
        </nav>
      </div>
      <Gallery
        dataUrl="/data/quiz/art.json"
        groups={artGroups}
        groupLabel="movements"
        itemNoun="works"
        answerNoun="artists"
        searchPlaceholder="filter by artist or title"
      />
    </main>
  );
}
