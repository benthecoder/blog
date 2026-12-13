import Link from "next/link";
import type { ReactNode } from "react";
import { cx } from "@/components/ui/cx";

const TONE_CLASS = {
  muted: "text-muted",
  danger: "font-bold text-danger",
  success: "font-bold text-success",
} as const;

/**
 * One course as two lines: the plain name with its right-aligned label (track,
 * credits, or grade), then one muted line of facts.
 */
export default function CourseRow({
  href,
  title,
  track,
  trackTone = "muted",
  meta,
}: {
  href: string;
  title: string;
  track?: string;
  trackTone?: keyof typeof TONE_CLASS;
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
      <span
        className={cx(
          "text-sm leading-6 tabular-nums whitespace-nowrap",
          TONE_CLASS[trackTone]
        )}
      >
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
