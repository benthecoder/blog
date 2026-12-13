import Link from "next/link";
import type { ReactNode } from "react";

/**
 * One course as two lines: the plain name with its right-aligned label, then
 * one muted line of facts.
 */
export default function CourseRow({
  href,
  title,
  track,
  meta,
}: {
  href: string;
  title: string;
  track?: string;
  meta?: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="group grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-primary no-underline focus-ring"
    >
      <span className="min-w-0 text-base leading-6 group-hover:text-accent">
        {title}
      </span>
      <span className="text-sm leading-6 text-muted tabular-nums whitespace-nowrap">
        {track}
      </span>
      {meta ? (
        <span className="col-span-2 min-w-0 text-sm leading-5 text-muted">
          {meta}
        </span>
      ) : null}
    </Link>
  );
}
