import type { Metadata } from "next";
import Link from "next/link";
import { ART_QUIZ_ARTISTS, artQuizWorks } from "@/config/artQuiz";
import { pageMetadata } from "@/utils/pageMetadata";
import { ArtQuiz } from "./ArtQuiz";
import "./art-quiz.css";

export const metadata: Metadata = pageMetadata({
  title: "art quiz",
  description:
    "name the artist. public-domain works from the Met, the Art Institute of Chicago and the Cleveland Museum of Art",
  path: "/quiz/art",
});

const artists = ART_QUIZ_ARTISTS.map(({ name, short }) => ({
  name,
  short,
})).sort((a, b) => a.short.localeCompare(b.short));

export default function ArtQuizPage() {
  return (
    <main
      id="content"
      className="mx-auto w-full max-w-6xl px-4 pt-8 pb-32 lg:px-10 lg:pt-12"
    >
      <nav aria-label="Breadcrumb" className="text-xs text-muted">
        <Link href="/" className="focus-ring hover:text-accent">
          home
        </Link>
        <span aria-hidden> / </span>
        <span>art quiz</span>
      </nav>
      <h1 className="mt-6 mb-8 text-2xl font-bold text-primary">art quiz</h1>
      <ArtQuiz artists={artists} works={artQuizWorks} />
    </main>
  );
}
