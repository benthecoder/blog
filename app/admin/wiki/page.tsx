import Link from "next/link";
import AdminNavigation from "@/components/admin/AdminNavigation";
import { getWikiEntries, groupWikiByCategory } from "@/utils/wiki/wiki";

export default function AdminWikiPage() {
  const entries = getWikiEntries();
  const groups = groupWikiByCategory(entries);

  return (
    <div className="min-h-dvh bg-surface px-4 py-8 sm:px-8 sm:py-10">
      <div className="mx-auto w-full max-w-4xl">
        <AdminNavigation section="wiki" />
        <header className="mb-8 flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-5">
          <div>
            <h1 className="text-2xl font-light text-accent">wiki pages</h1>
            <p className="mt-1 text-xs text-meta tabular-nums">
              {entries.length} pages
            </p>
          </div>
          <Link
            href="/admin/wiki/edit/new"
            className="focus-ring min-h-11 inline-flex items-center text-sm text-accent underline underline-offset-4"
          >
            new wiki page →
          </Link>
        </header>

        {groups.length === 0 ? (
          <p className="text-sm text-muted">
            no wiki pages yet. start one from a template in{" "}
            <code>templates/wiki/</code>.
          </p>
        ) : (
          <div className="space-y-8">
            {groups.map((group) => (
              <section key={group.category}>
                <h2 className="eyebrow mb-3">{group.category}</h2>
                <ul className="space-y-2 text-sm">
                  {group.entries.map((entry) => (
                    <li
                      key={entry.slug}
                      className="flex flex-wrap items-baseline justify-between gap-2"
                    >
                      <Link
                        href={`/admin/wiki/edit/${encodeURIComponent(entry.slug)}`}
                        className="focus-ring text-accent hover:underline underline-offset-4"
                      >
                        {entry.title}
                      </Link>
                      <span className="text-xs text-meta tabular-nums">
                        {entry.cardCount > 0 ? `${entry.cardCount} cards` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
