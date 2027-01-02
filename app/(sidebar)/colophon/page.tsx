import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { pageMetadata } from "@/utils/pageMetadata";
import ColophonInks from "./ColophonInks";

export const metadata: Metadata = pageMetadata({
  title: "colophon",
  description: "Colophon for bneo.xyz.",
  path: "/colophon",
});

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

const functionality = [
  {
    label: "search",
    note: (
      <>
        ⌘K, or ctrl+K, opens search from any page. it matches keywords and
        meaning, and ranks results by both.
      </>
    ),
  },
  {
    label: "margin previews",
    note: "on a wide screen, pointing at a post in the archive shows its preview in the right margin, lined up with the row. elsewhere the preview floats beside the link.",
  },
  {
    label: "sidenotes",
    note: "footnotes move into the right margin on wide screens. on smaller screens they stay at the end of the post.",
  },
  {
    label: "curius",
    href: "/curius",
    note: "saves from curius, grouped by week. opening a save shows its highlights in the right margin on wide screens, or as a sheet on smaller ones.",
  },
  {
    label: "photos",
    note: (
      <>
        photos in posts are set as instant prints. opening a print, or a photo
        on <a href="https://photos.bneo.xyz">photos.bneo.xyz</a>, lifts it from
        its place on the page into the viewer, and back when it closes.
      </>
    ),
  },
  {
    label: "flashcards",
    href: "/wiki",
    note: "wiki pages can end in flashcards. each card is a question that opens to its answer, and opening one animates the cards below it into place.",
  },
  {
    label: "linked from",
    note: "posts and wiki pages end with the pages that link to them.",
  },
  {
    label: "on this day",
    note: "a post ends with entries written on the same date in other years.",
  },
  {
    label: "keyboard",
    note: (
      <>
        r opens a random post. on a post, the left and right arrow keys move to
        the previous and next one, and z hides the sidebar and sidenotes on a
        wide screen.
      </>
    ),
  },
  {
    label: "places",
    note: (
      <>
        <a href="https://maps.bneo.xyz">maps.bneo.xyz</a> is a map of places,
        with notes from travels.
      </>
    ),
  },
] as const;

const css = [
  {
    label: "anchor positioning",
    note: "places the margin previews, the curius margin note, the sidebar hover labels, the contents tick and the about timeline photos next to the element they belong to, without measuring in JavaScript.",
  },
  {
    label: "scroll-driven animations",
    note: "the curius margin note follows its save down the page as you scroll.",
  },
  {
    label: "view transitions",
    note: "carry a photo or sketch into its viewer, and ease wiki flashcards and the mobile contents list open and closed.",
  },
  {
    label: "corner-shape",
    note: "rounded images and the floating preview use squircle corners where the browser supports them.",
  },
  {
    label: "sibling-index()",
    note: "fans a row of prints out from its middle, turning each print by its place in the row.",
  },
] as const;

function Items({
  items,
}: {
  items: readonly { label: string; href?: string; note: ReactNode }[];
}) {
  return (
    <ul>
      {items.map(({ label, href, note }) => (
        <li key={label}>
          {href ? <Link href={href}>{label}</Link> : label} — {note}
        </li>
      ))}
    </ul>
  );
}

export default function ColophonPage() {
  return (
    <article className="prose max-w-none">
      <h1>colophon</h1>
      <ul>
        <li>
          Fonts:{" "}
          <a href="https://fonts.google.com/specimen/Averia+Serif+Libre">
            Averia Serif Libre
          </a>
          , with Cormorant Garamond italic on photo captions
        </li>
        <li>
          <ColophonInks />
        </li>
        <li>Paper: a flat sheet with a faint fiber grain</li>
        <li>Icons: homemade</li>
        <li>
          Sounds: <a href="https://github.com/Danilaa1/cuelume">Cuelume</a>
        </li>
        <li>
          Tech: <a href="https://nextjs.org/">Next.js</a>,{" "}
          <a href="https://tailwindcss.com/">Tailwind CSS</a>
        </li>
        <li>
          Data: <a href="https://neon.com/">Neon Postgres</a>
        </li>
        <li>
          Host: <a href="https://vercel.com/">Vercel</a>
        </li>
        <li>
          Github:{" "}
          <a href="https://github.com/benthecoder/blog">benthecoder/blog</a>
        </li>
        <li>
          Feed:{" "}
          <Link href="/rss.xml" prefetch={false}>
            rss
          </Link>
        </li>
      </ul>

      <h2 id="functionality">functionality</h2>
      <Items items={functionality} />

      <h2 id="css">css</h2>
      <Items items={css} />

      <h2>corners</h2>
      <Items items={corners} />
    </article>
  );
}
