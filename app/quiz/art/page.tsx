import type { Metadata } from "next";
import { ART_QUIZ_JSON } from "@/config/paths";
import { pageMetadata } from "@/utils/pageMetadata";
import { loadQuizDeck } from "../loadDeck";
import { summarizeGroups } from "../quiz";
import { Quiz } from "../QuizPlayer";
import "../quiz.css";

const MOVEMENT_ORDER = [
  "Medieval",
  "Early Renaissance",
  "High Renaissance",
  "Northern Renaissance",
  "Baroque",
  "Dutch Golden Age",
  "Rococo",
  "Neoclassicism",
  "Romanticism",
  "Realism",
  "Impressionism",
  "Post-Impressionism",
  "Symbolism",
  "Early Modern",
  "Ukiyo-e",
  "Japanese painting",
  "Chinese painting",
  "West & South Asian",
] as const;

const deck = loadQuizDeck(ART_QUIZ_JSON);
const groups = summarizeGroups(deck, MOVEMENT_ORDER);

export const metadata: Metadata = pageMetadata({
  title: "art quiz",
  description: `name the artist behind ${deck.length} public-domain works`,
  path: "/quiz/art",
});

export default function ArtQuizPage() {
  return (
    <main
      id="content"
      className="mx-auto w-full max-w-6xl px-4 pt-8 pb-32 lg:px-10 lg:pt-12"
    >
      <h1 className="mb-8 text-2xl font-bold text-primary">art quiz</h1>
      <Quiz
        config={{
          dataUrl: "/data/quiz/art.json",
          prompt: "who made this?",
          answerLabel: "artist",
          groupLabel: "movements",
          itemNoun: "works",
          groups,
        }}
      />
    </main>
  );
}
