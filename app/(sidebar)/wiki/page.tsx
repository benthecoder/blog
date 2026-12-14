import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { getWikiEntries, groupWikiByCategory } from "@/utils/wiki/wiki";

export const metadata: Metadata = pageMetadata({
  title: "wiki",
  description: "evergreen research notes and personal reference",
  path: "/wiki",
});

export default function WikiIndexPage() {
  const entries = getWikiEntries();
  const groups = groupWikiByCategory(entries);
  const totalCards = entries.reduce((sum, entry) => sum + entry.cardCount, 0);

  return (
    <div className="mx-auto max-w-[65ch]">
      <header className="mb-10">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <h1 className="text-2xl font-bold tracking-tight text-primary">
            wiki
          </h1>
          {totalCards > 0 && (
            <Link
              href="/wiki/review"
              className="focus-ring text-sm text-accent hover:underline underline-offset-4"
            >
              review flashcards →
            </Link>
          )}
        </div>
        <p className="mt-2 text-sm text-meta">
          evergreen notes on things i want to remember.
        </p>
      </header>

      {groups.length === 0 ? (
        <p className="text-sm text-muted">no wiki pages yet.</p>
      ) : (
        <div className="space-y-10">
          {groups.map((group) => (
            <section key={group.category}>
              <h2 className="eyebrow mb-3">{group.category}</h2>
              <ul className="space-y-2.5">
                {group.entries.map((entry) => (
                  <li key={entry.slug} className="leading-relaxed">
                    <Link
                      href={`/wiki/${encodeURIComponent(entry.slug)}`}
                      className="focus-ring text-base text-accent hover:underline underline-offset-4"
                    >
                      {entry.title}
                    </Link>
                    {entry.description ? (
                      <p className="text-sm text-meta">{entry.description}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
