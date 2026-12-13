import Link from "next/link";
import { cx } from "@/components/ui/cx";
import {
  formatGpa,
  formatPhase,
  formatShortDate,
  gradeLabel,
  type TranscriptCourse,
  type TranscriptTerm,
} from "@/lib/transcript";
import { courseCitation, humanName } from "@/lib/curriculum";

function gradeClass(course: TranscriptCourse): string {
  if (course.status === "failed" || course.letter === "F") {
    return "font-bold text-danger";
  }
  if (course.status === "passed") {
    return "font-bold text-primary";
  }
  return "text-muted";
}

/**
 * Editorial registrar ledger: hairline rule beneath each term heading,
 * aligned tabular columns for credits and final grades, zero cell borders.
 */
export default function TranscriptList({ terms }: { terms: TranscriptTerm[] }) {
  if (terms.length === 0) {
    return (
      <p className="m-0 text-sm text-muted">
        no completed terms on record yet.
      </p>
    );
  }

  return (
    <div className="space-y-8">
      {terms.map((term) => {
        const meta = [
          `${formatShortDate(term.starts)} – ${formatShortDate(term.ends)}`,
          term.term_gpa != null
            ? `gpa ${formatGpa(term.term_gpa)}`
            : formatPhase(term.phase),
        ].join(" · ");

        return (
          <div key={term.term} className="space-y-2.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-1.5">
              <h3 className="m-0 text-sm font-bold text-primary">
                {term.label.toLowerCase()}
              </h3>
              <span className="text-xs text-muted tabular-nums">{meta}</span>
            </div>

            <ul className="m-0 list-none space-y-2 p-0">
              {term.courses.map((course) => {
                const citation =
                  courseCitation(course.id) || course.institution;
                return (
                  <li key={`${term.term}-${course.id}`}>
                    <Link
                      href={`/syllabus/${course.id}`}
                      className="group grid grid-cols-[minmax(0,1fr)_3.25rem_2.5rem] items-baseline gap-x-3 text-primary no-underline focus-ring"
                    >
                      <span className="min-w-0 truncate">
                        <span className="text-base leading-6 group-hover:text-accent">
                          {humanName(course)}
                        </span>
                        {citation ? (
                          <span className="ml-2 text-sm text-muted">
                            {citation}
                          </span>
                        ) : null}
                      </span>
                      <span className="text-right text-sm text-muted tabular-nums whitespace-nowrap">
                        {`${course.credits} cr`}
                      </span>
                      <span
                        className={cx(
                          "text-right text-sm tabular-nums whitespace-nowrap",
                          gradeClass(course)
                        )}
                      >
                        {gradeLabel(course)}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>

            {term.note ? (
              <p className="m-0 pt-1 text-xs leading-relaxed text-muted">
                {term.note}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
