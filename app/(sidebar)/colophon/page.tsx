import type { Metadata } from "next";
import Link from "next/link";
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
        </li>
        <li>
          <ColophonInks />
        </li>
        <li>Icons: homemade</li>
        <li>
          Sounds: <a href="https://github.com/Danilaa1/cuelume">Cuelume</a>
        </li>
        <li>
          Tech: <a href="https://nextjs.org/">Next.js</a>,{" "}
          <a href="https://tailwindcss.com/">Tailwind CSS</a>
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
