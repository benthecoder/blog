import type { Metadata } from "next";
import Link from "next/link";
import { artQuizWorks, MOVEMENTS } from "@/config/artQuiz";
import { pageMetadata } from "@/utils/pageMetadata";
import { ArtQuiz, type Artist, type MovementGroup } from "./ArtQuiz";
import "./art-quiz.css";

export const metadata: Metadata = pageMetadata({
  title: "art quiz",
  description: `name the artist behind ${artQuizWorks.length} public-domain works`,
  path: "/quiz/art",
});

const byName = new Map<string, Artist>();
for (const work of artQuizWorks) {
  const artist = byName.get(work.artist);
  if (artist) artist.works++;
  else
    byName.set(work.artist, {
      name: work.artist,
      movement: work.movement,
      works: 1,
    });
}
const artists = [...byName.values()].sort((a, b) =>
  a.name.localeCompare(b.name)
);

const movements: MovementGroup[] = MOVEMENTS.map((name) => ({
  name,
  works: artQuizWorks.filter((w) => w.movement === name).length,
})).filter((m) => m.works > 0);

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
      <ArtQuiz artists={artists} movements={movements} works={artQuizWorks} />
    </main>
  );
}
