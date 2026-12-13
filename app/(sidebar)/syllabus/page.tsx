import type { Metadata } from "next";
import Link from "next/link";
import { cx } from "@/components/ui/cx";
import { pageMetadata } from "@/utils/pageMetadata";
import { Section } from "@/components/layout/Section";
import CourseRow from "@/components/syllabus/CourseRow";
import TranscriptList from "@/components/syllabus/TranscriptList";
import WeekTicks from "@/components/syllabus/WeekTicks";
import {
  UP_NEXT,
  courseCitation,
  humanName,
  mergedCourse,
} from "@/lib/curriculum";
import {
  currentTermOf,
  formatGpa,
  formatShortDate,
  gradeLabel,
  loadTranscript,
  type TranscriptCourse,
} from "@/lib/transcript";

export const metadata: Metadata = pageMetadata({
  title: "syllabus",
  description: "my RL gym: a place to train how I think",
  path: "/syllabus",
});

function standingTone(label: string): string {
  const lower = label.toLowerCase();
  if (lower.includes("probation")) return "font-bold text-danger";
  if (lower.includes("dean")) return "font-bold text-success";
  return "text-primary";
}

function activeCourseBadge(course: TranscriptCourse): {
  label: string;
  tone: "muted" | "danger" | "success";
} {
  if (course.letter) {
    const tone =
      course.status === "failed" || course.letter === "F"
        ? "danger"
        : course.status === "passed"
          ? "success"
          : "muted";
    return { label: course.letter, tone };
  }
  if (course.status === "upcoming") {
    return { label: `${course.credits} cr`, tone: "muted" };
  }
  return { label: gradeLabel(course), tone: "muted" };
}

export default async function SyllabusPage() {
  const transcript = await loadTranscript();
  const { standing } = transcript;
  const currentTerm = currentTermOf(transcript);
  const archivedTerms = transcript.terms.filter(
    (term) => term.term !== currentTerm?.term
  );

  const standingFacts = [
    standing.cumulative_gpa != null
      ? `gpa ${formatGpa(standing.cumulative_gpa)}`
      : `${standing.max_courses}-course cap`,
    standing.credits_earned > 0
      ? `${standing.credits_earned} credits earned`
      : "",
    standing.total_streams > 0 ? `${standing.total_streams} streamed` : "",
    standing.total_posts > 0 ? `${standing.total_posts} notes` : "",
  ].filter(Boolean);

  const currentTermNote = currentTerm
    ? [
        `${formatShortDate(currentTerm.starts)} – ${formatShortDate(currentTerm.ends)}`,
        "weekly due mon 4am et",
        currentTerm.phase !== "upcoming"
          ? `${currentTerm.late_days_used}/${currentTerm.late_days_budget} late days used`
          : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  return (
    <>
      <article className="prose">
        <h1>syllabus</h1>
        <p>
          my RL gym: I put in the reps, read the reward signal, and train how I
          think.
        </p>
        <p className="not-prose mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
          <Link href="/syllabus/about">about</Link>
          <span aria-hidden="true">·</span>
          <Link href="/syllabus/all#map">knowledge map</Link>
          <span aria-hidden="true">·</span>
          <a href="https://github.com/benthecoder/learn">public registrar</a>
        </p>
      </article>

      <div className="mt-8 space-y-1 text-sm text-muted tabular-nums">
        <p className="m-0">
          <span className={standingTone(standing.label)}>
            {standing.label.toLowerCase()}
          </span>
          {standingFacts.length > 0 ? ` · ${standingFacts.join(" · ")}` : ""}
        </p>
        {standing.weak_concepts.length > 0 ? (
          <p className="m-0">
            {`review: ${standing.weak_concepts.join(", ")}`}
          </p>
        ) : null}
      </div>

      <div className="mt-12 space-y-12">
        {currentTerm ? (
          <Section
            id="enrolled"
            title={currentTerm.label.toLowerCase()}
            note={currentTermNote}
          >
            <ol className="m-0 list-none space-y-5 p-0">
              {currentTerm.courses.map((course) => {
                const citation =
                  courseCitation(course.id) || course.institution;
                const badge = activeCourseBadge(course);
                const nextUnit = course.units.find(
                  (u) => u.id === course.next_unlocked_unit
                );
                const nextDue = nextUnit
                  ? `due ${formatShortDate(nextUnit.due_at)}`
                  : "";
                const metaFacts = [
                  citation,
                  course.instructor,
                  course.graded_count > 0
                    ? `${course.graded_count}/${course.total_units} weeks`
                    : "",
                  nextUnit ? `week ${nextUnit.week} next` : "term complete",
                ].filter(Boolean);

                return (
                  <li key={course.id}>
                    <Link
                      href={`/syllabus/${course.id}`}
                      className="group block text-primary no-underline focus-ring"
                    >
                      <div className="flex items-baseline justify-between gap-x-4">
                        <span className="min-w-0 text-base leading-6 group-hover:text-accent">
                          {humanName(course)}
                        </span>
                        <span
                          className={cx(
                            "text-sm leading-6 tabular-nums whitespace-nowrap",
                            badge.tone === "danger"
                              ? "font-bold text-danger"
                              : badge.tone === "success"
                                ? "font-bold text-success"
                                : "text-muted"
                          )}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm leading-5 text-muted">
                        <WeekTicks
                          units={course.units}
                          nextUnitId={course.next_unlocked_unit}
                        />
                        <span>
                          {metaFacts.join(" · ")}
                          {nextDue ? (
                            <>
                              {" · "}
                              <span className="whitespace-nowrap">
                                {nextDue}
                              </span>
                            </>
                          ) : null}
                          {course.missed_count > 0 ? (
                            <>
                              {" · "}
                              <span className="font-bold whitespace-nowrap text-danger">
                                {`${course.missed_count} missed`}
                              </span>
                            </>
                          ) : null}
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </Section>
        ) : null}

        <Section
          id="transcript"
          title="transcript"
          note="weeks 1–2 add/drop · weeks 3–6 withdraw (W) · locked after week 6, below 60% stamps F"
        >
          <TranscriptList terms={archivedTerms} />
        </Section>

        <Section
          id="up-next"
          title="up next"
          more={[{ href: "/syllabus/all", label: "all courses" }]}
        >
          <ul className="m-0 list-none space-y-4 p-0">
            {UP_NEXT.map((item) => {
              const course = mergedCourse(item.courseId);
              const citation = [
                courseCitation(item.courseId),
                "citationExtra" in item ? item.citationExtra : "",
              ]
                .filter(Boolean)
                .join(", ");
              return (
                <li key={item.courseId}>
                  <CourseRow
                    href={`/syllabus/${item.courseId}`}
                    title={course ? humanName(course) : item.courseId}
                    track={item.track}
                    meta={citation}
                  />
                </li>
              );
            })}
          </ul>
        </Section>
      </div>
    </>
  );
}
