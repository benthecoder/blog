import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Backlinks from "@/components/content/Backlinks";
import DetailsTransition from "@/components/ui/DetailsTransition";
import MarkdownContent from "@/components/posts/MarkdownContent";
import { getPostContent } from "@/utils/content/posts";
import { pageMetadata } from "@/utils/pageMetadata";
import {
  categoryBreadcrumbs,
  getWikiEntries,
  loadWikiPage,
} from "@/utils/wiki/wiki";

export function generateStaticParams() {
  return getWikiEntries().map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = loadWikiPage(slug);
  if (!page)
    return pageMetadata({
      title: "wiki",
      description: "",
      path: `/wiki/${slug}`,
    });
  return pageMetadata({
    title: page.title,
    description: page.description || `${page.title} — wiki`,
    path: `/wiki/${slug}`,
  });
}

function formatUpdated(raw: string): string {
  if (!raw) return "";
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) return raw;
  return new Date(parsed).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// card.id is "<slug>#<number>". The slug is already in the address, and the
// prefix keeps card anchors apart from ordinary heading anchors.
function cardAnchor(id: string): string {
  return `card-${id.slice(id.lastIndexOf("#") + 1)}`;
}

export default async function WikiEntryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = loadWikiPage(slug);
  if (!page) {
    // Preserve old links for entries that were consolidated into posts/.
    if (getPostContent(slug)) {
      permanentRedirect(`/posts/${encodeURIComponent(slug)}`);
    }
    notFound();
  }

  const crumbs = categoryBreadcrumbs(page.category);
  const updated = formatUpdated(page.lastUpdated);

  return (
    <div className="mx-auto max-w-[65ch] wrap-anywhere">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 flex flex-wrap items-center gap-1.5 text-xs text-meta"
      >
        <Link
          href="/wiki"
          className="focus-ring hover:text-accent transition-colors"
        >
          wiki
        </Link>
        {crumbs.map((crumb) => (
          <span key={crumb} className="inline-flex items-center gap-1.5">
            <span aria-hidden="true">/</span>
            <span>{crumb}</span>
          </span>
        ))}
      </nav>

      <header className="mb-10">
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-balance text-primary">
          {page.title}
        </h1>
        {page.description ? (
          <p className="mt-2 text-base text-secondary">{page.description}</p>
        ) : null}
        {updated ? (
          <p className="mt-2 text-xs text-meta">updated {updated}</p>
        ) : null}
      </header>

      <article className="prose dark:prose-invert max-w-none text-base leading-relaxed">
        <MarkdownContent content={page.bodyWithoutCards} />
      </article>

      {page.cards.length > 0 && (
        <section
          aria-label="Flashcards"
          className="mt-12 border-t border-line pt-6"
        >
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="eyebrow">flashcards</h2>
            <Link
              href={`/wiki/review?slug=${encodeURIComponent(slug)}`}
              className="focus-ring text-xs text-accent hover:underline underline-offset-4"
            >
              drill these →
            </Link>
          </div>
          {/* The list scopes the transition, so opening a card moves the
              cards below it along instead of jumping. */}
          <DetailsTransition className="space-y-3" openFromHash>
            {page.cards.map((card) => (
              <details
                key={card.id}
                id={cardAnchor(card.id)}
                className="group py-1"
              >
                <summary className="focus-ring cursor-pointer text-sm text-primary hover:text-accent">
                  {card.question}
                </summary>
                <p className="mt-2 pl-4 text-sm text-secondary whitespace-pre-line">
                  {card.answer}
                </p>
              </details>
            ))}
          </DetailsTransition>
        </section>
      )}

      <Backlinks contentRef={{ kind: "wiki", slug }} />
    </div>
  );
}
