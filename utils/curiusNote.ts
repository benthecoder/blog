/** A short, quiet line from a thought to sit under its link on /curius. */
export function quietThoughtNote(content: string, max = 180): string {
  const text = content
    .replace(/^[-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text
    .slice(0, max)
    .replace(/\s+\S*$/, "")
    .trimEnd();
  return `${cut || text.slice(0, max).trimEnd()}…`;
}
