import "server-only";
import { ART_QUIZ_JSON } from "@/config/paths";
import { loadQuizDeck } from "../loadDeck";
import { summarizeGroups } from "../quiz";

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

export const artDeck = loadQuizDeck(ART_QUIZ_JSON);
export const artGroups = summarizeGroups(artDeck, MOVEMENT_ORDER);
