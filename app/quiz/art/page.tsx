import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { Quiz } from "../QuizPlayer";
import "../quiz.css";
import { artDeck, artGroups } from "./artDeck";

export const metadata: Metadata = pageMetadata({
  title: "art quiz",
  description: `name the artist behind ${artDeck.length} public-domain works`,
  path: "/quiz/art",
});

export default function ArtQuizPage() {
  return (
    <main
      id="content"
      className="mx-auto w-full max-w-6xl px-4 pt-8 pb-32 lg:px-10 lg:pt-12"
    >
      <div className="mb-8 flex items-baseline gap-6">
        <h1 className="text-2xl font-bold text-primary">art quiz</h1>
        <nav aria-label="Art quiz sections" className="flex gap-4 text-sm">
          <span aria-current="page" className="text-primary">
            quiz
          </span>
          <Link
            href="/quiz/art/gallery"
            className="focus-ring text-muted hover:text-accent"
          >
            gallery
          </Link>
        </nav>
      </div>
      <Quiz
        config={{
          dataUrl: "/data/quiz/art.json",
          prompt: "who made this?",
          answerLabel: "artist",
          answerNoun: "artists",
          groupLabel: "movements",
          itemNoun: "works",
          groups: artGroups,
        }}
      />
    </main>
  );
}
