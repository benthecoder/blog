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
    return "font-bold text-success";
  }
  return "text-muted";
}

export default function TranscriptList({ terms }: { terms: TranscriptTerm[] }) {
  if (terms.length === 0) {
    return <p className="m-0 text-sm text-muted">no terms recorded yet.</p>;
  }

  return (
    <div className="space-y-8">
      {terms.map((term) => {
        const meta = [
          formatPhase(term.phase),
          `${formatShortDate(term.starts)} – ${formatShortDate(term.ends)}`,
          term.term_gpa != null ? `gpa ${formatGpa(term.term_gpa)}` : "",
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <div key={term.term} className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="m-0 text-base font-bold text-primary">
                {term.label.toLowerCase()}
              </h3>
              <span className="text-sm text-muted tabular-nums">{meta}</span>
            </div>

            {term.note ? (
              <p className="m-0 text-sm leading-relaxed text-muted">
                {term.note}
              </p>
            ) : null}

            <ul className="m-0 list-none space-y-2 p-0">
              {term.courses.map((course) => {
                const citation =
                  courseCitation(course.id) || course.institution;
                const progress =
                  course.status === "withdrawn"
                    ? `${course.credits} cr`
                    : `${course.credits} cr · ${course.graded_count}/${course.total_units} wk`;
                return (
                  <li key={`${term.term}-${course.id}`}>
                    <Link
                      href={`/syllabus/${course.id}`}
                      className="group grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 text-primary no-underline focus-ring"
                    >
                      <span className="min-w-0">
                        <span className="text-base leading-6 group-hover:text-accent">
                          {humanName(course)}
                        </span>
                        <span className="ml-2 text-sm text-muted">
                          {[citation, progress].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span
                        className={cx(
                          "text-sm tabular-nums whitespace-nowrap",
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
          </div>
        );
      })}
    </div>
  );
}
