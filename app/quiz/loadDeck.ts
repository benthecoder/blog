import "server-only";
import fs from "node:fs";
import { QuizDeckSchema, type QuizItem } from "./quiz";

export function loadQuizDeck(filePath: string): QuizItem[] {
  const raw: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
  return QuizDeckSchema.parse(raw);
}
