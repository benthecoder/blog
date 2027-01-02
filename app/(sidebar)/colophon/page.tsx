import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import MarkdownContent from "@/components/posts/MarkdownContent";
import OnThisDay from "@/components/posts/OnThisDay";
import PostImage from "@/components/posts/PostImage";
import PostList from "@/components/posts/PostList";
import DetailsTransition from "@/components/ui/DetailsTransition";
import { getSameDayPosts } from "@/utils/content/onThisDay";
import { getPostPreviewData } from "@/utils/content/preview";
import { getImageMeta } from "@/utils/content/imageMeta";
import ColophonInks from "./ColophonInks";
import { opening, principles } from "./notes";

export const metadata: Metadata = pageMetadata({
  title: "colophon",
  description: "Colophon for bneo.xyz.",
  path: "/colophon",
});

const updated = "january 1, 2027";

const corners = [
  {
    href: "/wiki",
    label: "wiki",
    note: "evergreen research notes and flashcards",
  },
  { href: "/recipes", label: "recipes", note: "things i cook" },
  { href: "/projects", label: "projects", note: "software and experiments" },
  { href: "/papers", label: "papers", note: "papers worth keeping" },
  { href: "/quiz/art", label: "art quiz", note: "paintings by memory" },
  {
    href: "/connections",
    label: "connections",
    note: "map of how entries relate",
  },
  { href: "/sketch", label: "sketches", note: "drawings" },
  { href: "/uses", label: "uses", note: "tools and objects i use" },
] as const;

// Real archive rows, so the margin preview behaves exactly as it does on /posts.
const previewRows = ["hkday1", "050526", "281026"].flatMap((slug) => {
  const preview = getPostPreviewData(slug);
  return preview
    ? [{ slug, title: preview.title, date: preview.date, preview }]
    : [];
});

const printSrc = "/images/hk1.jpeg";
const printAlt = "rainy HK near temple street";

const sidenoteSample = [
  "footnotes are written the usual markdown way.[^margin]",
  "",
  "[^margin]: from 1280px wide, each footnote is copied into the right margin beside the paragraph that cites it.",
].join("\n");

const typeSample = [
  "a paragraph set in averia serif libre, with `text-wrap: pretty` so the last line rarely ends on a single word. inline `code` sits on a tinted background, and a [link to another page](/posts) carries the same hand-drawn underline as [a link to another site](https://developer.mozilla.org/en-US/docs/Web/CSS/text-wrap).",
  "",
  "1. ordered lists use decimal numbers",
  "2. with the marker in the muted ink",
  "",
  "- unordered lists drop the default bullet",
  "- for a small circle in the muted ink",
  "",
  "> a blockquote is set in the muted ink, with a thin rule on its left and no italic.",
  "",
  "```css",
  ".prose :is(h1, h2, h3) {",
  "  text-wrap: balance;",
  "}",
  "```",
].join("\n");

export default function ColophonPage() {
  const sameDay = getSameDayPosts("hkday1");

  return (
    <article className="prose max-w-none">
      <h1>colophon</h1>
      <p className="text-xs text-meta">updated {updated}</p>

      {opening.map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}

      {principles.length > 0 && (
        <>
          <h2 id="principles">principles</h2>
          {principles.map(({ title, paragraphs }) => (
            <section key={title}>
              <h3>{title}</h3>
              {paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
        </>
      )}

      <h2 id="functionality">functionality</h2>

      <h3>margin previews</h3>
      <p>
        pointing at a post title in the archive, or focusing it with the
        keyboard, opens a preview with the post&rsquo;s date and opening lines.
        on a wide screen, archive rows put the preview in the right margin,
        lined up with the row. links inside posts, and rows on narrower screens,
        get a card that floats beside the link instead. these are the same rows
        as in the archive:
      </p>
      <div className="not-prose my-6">
        <PostList posts={previewRows} />
      </div>

      <h3>photo prints</h3>
      <p>
        each photo in a post is set as an instant print, with its caption on the
        strip below in cormorant garamond italic. opening a print lifts it from
        its place on the page into the viewer, and closing it with escape or a
        click outside lifts it back. with reduced motion turned on, the viewer
        opens without the lift. photos on{" "}
        <a href="https://photos.bneo.xyz">photos.bneo.xyz</a> open the same way.
      </p>
      <div className="my-6 max-w-xs">
        <PostImage
          src={printSrc}
          alt={printAlt}
          meta={getImageMeta(printSrc)}
        />
      </div>

      <h3>sidenotes</h3>
      <p>
        a footnote is copied into an aside placed after the paragraph that cites
        it. from 1280px wide, the aside floats into the right margin, and the
        footnotes section at the end of the post is hidden but still reachable
        by keyboard. below that width the aside stays hidden and the footnotes
        render at the end as usual. on a post, zen mode hides the sidenotes
        along with the sidebar.
      </p>
      <MarkdownContent content={sidenoteSample} />

      <h3>curius</h3>
      <p>
        <Link href="/curius">curius</Link> lists saves from curius, grouped by
        week. opening a save shows its highlights in a note in the right margin
        on screens at least 1112px wide, when the browser supports anchor
        positioning and scroll-driven animations. the note lines up with the
        opened save and follows it as the page scrolls. narrower windows, and
        other browsers, open the highlights as a sheet instead.
      </p>

      <h3>flashcards</h3>
      <p>
        a wiki page can end with flashcards, written as <code>Q:</code> and{" "}
        <code>A:</code> lines under a <code>## cards</code> heading. each card
        is a question that opens to its answer. opening or closing one animates
        the cards below it into their new place instead of jumping. each card
        has an address like <code>#card-2</code>, and following that link
        scrolls to the card and opens it.
      </p>
      <DetailsTransition className="my-6 space-y-3" openFromHash>
        <details id="card-1" className="group py-1">
          <summary className="focus-ring cursor-pointer text-sm text-primary hover:text-accent">
            what happens when a flashcard opens?
          </summary>
          <p className="mt-2 pl-4 text-sm text-secondary whitespace-pre-line">
            the answer appears, and the cards below move down with it rather
            than jumping.
          </p>
        </details>
      </DetailsTransition>

      <h3>linked from</h3>
      <p>
        posts and wiki pages end with a &ldquo;linked from&rdquo; list of the
        pages that point to them with a <code>[[wikilink]]</code>. the list
        comes from the link graph built from every page, and it is left out when
        nothing links to the page.
      </p>

      <h3>on this day</h3>
      <p>
        a post ends with the entries written on the same month and day in other
        years, each with its year. below is that list for{" "}
        <Link href="/posts/hkday1">hong kong day 1</Link>, from april 20, 2024:
      </p>
      {sameDay.length > 0 && (
        <div className="not-prose my-6">
          <OnThisDay posts={sameDay} />
        </div>
      )}

      <h3>search</h3>
      <p>
        <code>⌘K</code>, or <code>ctrl K</code>, opens search from any page, and
        so does the search button on the archive. by default results are ranked
        by keywords and meaning together; the search panel can switch to
        keywords only or meaning only. typing the start of &ldquo;zen
        mode&rdquo; lists that command.
      </p>

      <h3>keyboard</h3>
      <ul>
        <li>
          <code>r</code> opens a random post, unless you are typing in a field
          or a dialog is open.
        </li>
        <li>
          <code>←</code> and <code>→</code> move to the previous and next post.
        </li>
        <li>
          <code>z</code> turns on zen mode on a post, on screens at least 1024px
          wide, which hides the sidebar and sidenotes. <code>esc</code> leaves
          it.
        </li>
        <li>
          <code>⌘K</code> or <code>ctrl K</code> opens search.
        </li>
      </ul>

      <h3>places</h3>
      <p>
        <a href="https://maps.bneo.xyz">maps.bneo.xyz</a> is a map of places,
        with notes from travels.
      </p>

      <h2 id="typography">typography</h2>
      <p>
        the site is set in{" "}
        <a href="https://fonts.google.com/specimen/Averia+Serif+Libre">
          averia serif libre
        </a>
        , loaded in light, regular and bold with italics. cormorant garamond
        italic is loaded only for photo captions. headings use{" "}
        <code>text-wrap: balance</code>, and paragraphs and list items use{" "}
        <code>text-wrap: pretty</code>. the page background is a flat paper
        color with a faint fiber grain tiled over it.
      </p>
      <ColophonInks />
      <MarkdownContent content={typeSample} />
      <h3>a third-level heading</h3>
      <p>
        like the other headings on this page. h1, h2 and h3 are balanced; h4
        keeps the same ink color.
      </p>
      <h4>a fourth-level heading</h4>
      <p>the smallest heading level used in posts.</p>

      <h2 id="css">css</h2>
      <ul>
        <li>
          <strong>anchor positioning</strong> places the margin preview beside
          its archive row, the curius note beside its save, the sidebar hover
          labels, the contents tick and the photos on the about timeline.
        </li>
        <li>
          <strong>scroll-driven animations</strong> move the curius margin note
          with its save, using the save&rsquo;s view timeline.
        </li>
        <li>
          <strong>view transitions</strong> lift a photo or sketch into its
          viewer and back, and move flashcards and the mobile contents list when
          they open or close.
        </li>
        <li>
          <strong>corner-shape</strong> gives rounded images and the floating
          preview squircle corners where the browser supports it.
        </li>
        <li>
          <strong>sibling-index()</strong> and <code>sibling-count()</code> fan
          a row of prints out from the middle, turning each print by its place
          in the row.
        </li>
        <li>
          <strong>color-scheme</strong> is <code>only light</code> on the light
          theme, which tells safari&rsquo;s adaptive dark mode not to recolor
          it, and <code>dark</code> on the dark theme.
        </li>
      </ul>

      <h2 id="stack">stack</h2>
      <ul>
        <li>
          <a href="https://nextjs.org/">next.js</a> builds the site with the app
          router.
        </li>
        <li>
          <a href="https://tailwindcss.com/">tailwind css</a> holds the color,
          type and shape tokens in <code>app/globals.css</code>.
        </li>
        <li>
          <a href="https://neon.com/">neon postgres</a> stores thoughts and the
          curius saves. a vercel cron syncs curius once a day, at 11:00 utc.
        </li>
        <li>published images live in cloudflare r2.</li>
        <li>
          <a href="https://vercel.com/">vercel</a> hosts the site.
        </li>
        <li>
          <a href="https://github.com/benthecoder/blog">benthecoder/blog</a> is
          the source.
        </li>
        <li>
          <a href="https://jakub.kr/outtrue">outtrue</a> adds design-system
          rules to oxlint, such as semantic tokens only and no raw color values.
        </li>
        <li>
          posts are written in markdown, with math rendered by katex and code
          highlighted by shiki.
        </li>
        <li>icons are homemade.</li>
        <li>
          hover sounds come from{" "}
          <a href="https://github.com/Danilaa1/cuelume">cuelume</a>.
        </li>
        <li>
          the feed is{" "}
          <Link href="/rss.xml" prefetch={false}>
            rss
          </Link>
          .
        </li>
      </ul>

      <h2>corners</h2>
      <ul>
        {corners.map(({ href, label, note }) => (
          <li key={href}>
            <Link href={href}>{label}</Link> — {note}
          </li>
        ))}
      </ul>
    </article>
  );
}
