export interface WikiCard {
  id: string;
  slug: string;
  pageTitle: string;
  question: string;
  answer: string;
}

const CARDS_HEADING_RE = /^##\s+(?:cards|flashcards)\s*$/i;
const NEXT_HEADING_RE = /^#{1,2}\s+/;
const QUESTION_RE = /^Q:\s*(.+)$/i;
const ANSWER_RE = /^A:\s*(.*)$/i;

/**
 * Extracts `Q:` / `A:` flashcards from a `## cards` (or `## flashcards`)
 * section in a wiki page and returns both the parsed cards and the markdown
 * with that section removed so the page can render cards interactively.
 */
export function extractWikiCards(
  markdown: string,
  slug: string,
  pageTitle: string
): { cards: WikiCard[]; bodyWithoutCards: string } {
  const lines = markdown.split(/\r?\n/);
  const cardsStart = lines.findIndex((line) =>
    CARDS_HEADING_RE.test(line.trim())
  );
  if (cardsStart === -1) {
    return { cards: [], bodyWithoutCards: markdown };
  }

  let cardsEnd = lines.length;
  for (let i = cardsStart + 1; i < lines.length; i++) {
    if (NEXT_HEADING_RE.test(lines[i] ?? "")) {
      cardsEnd = i;
      break;
    }
  }

  const sectionLines = lines.slice(cardsStart + 1, cardsEnd);
  const cards: WikiCard[] = [];
  let currentQuestion: string | null = null;
  let answerLines: string[] = [];

  const flush = () => {
    if (!currentQuestion) return;
    const answer = answerLines.join("\n").trim();
    if (answer) {
      cards.push({
        id: `${slug}#${cards.length + 1}`,
        slug,
        pageTitle,
        question: currentQuestion.trim(),
        answer,
      });
    }
    currentQuestion = null;
    answerLines = [];
  };

  for (const rawLine of sectionLines) {
    const trimmed = rawLine.trim();
    const qMatch = QUESTION_RE.exec(trimmed);
    if (qMatch) {
      flush();
      currentQuestion = qMatch[1] ?? "";
      continue;
    }
    if (!currentQuestion) continue;
    const aMatch = ANSWER_RE.exec(trimmed);
    if (aMatch && answerLines.length === 0) {
      answerLines.push(aMatch[1] ?? "");
    } else if (answerLines.length > 0) {
      answerLines.push(rawLine);
    }
  }
  flush();

  const before = lines.slice(0, cardsStart).join("\n").trimEnd();
  const after = lines.slice(cardsEnd).join("\n").trimStart();
  const bodyWithoutCards =
    before && after ? `${before}\n\n${after}` : before || after;

  return { cards, bodyWithoutCards };
}
