import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { Section } from "@/components/layout/Section";
import CourseRow from "@/components/syllabus/CourseRow";
import TranscriptList from "@/components/syllabus/TranscriptList";
import {
  UP_NEXT,
  courseCitation,
  humanName,
  mergedCourse,
} from "@/lib/curriculum";
import {
  currentTermOf,
  formatGpa,
  formatPhase,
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
  if (lower.includes("probation")) return "text-danger font-bold";
  if (lower.includes("dean")) return "text-success font-bold";
  return "text-primary";
}

function courseTrackTone(
  course: TranscriptCourse
): "muted" | "danger" | "success" {
  if (course.status === "failed" || course.letter === "F") return "danger";
  if (course.status === "passed") return "success";
  return "muted";
}

export default async function SyllabusPage() {
  const transcript = await loadTranscript();
  const { standing } = transcript;
  const currentTerm = currentTermOf(transcript);
  const weakLabel =
    standing.weak_concepts.length > 0
      ? standing.weak_concepts.join(", ")
      : "none";

  return (
    <>
      <article className="prose">
        <h1>syllabus</h1>
        <p>
          my RL gym: I put in the reps, read the reward signal, and train how I
          think. <Link href="/syllabus/about">learn more</Link> ·{" "}
          <a href="https://github.com/benthecoder/learn">public registrar</a>
        </p>
      </article>

      <div className="mt-12 space-y-12">
        <Section
          id="standing"
          title="standing"
          more={[{ href: "/syllabus/all#map", label: "knowledge map" }]}
        >
          <div className="space-y-1 text-sm text-muted tabular-nums">
            <p className="m-0">
              <span className={standingTone(standing.label)}>
                {standing.label.toLowerCase()}
              </span>
              {` · gpa ${formatGpa(standing.cumulative_gpa)} · ${standing.credits_earned} credits earned`}
            </p>
            <p className="m-0">
              {`cap ${standing.max_courses} courses/term · ${standing.total_streams} streams · ${standing.total_posts} notes · as of ${formatShortDate(transcript.as_of)}`}
            </p>
            <p className="m-0">{`weak concepts: ${weakLabel}`}</p>
          </div>
        </Section>

        {currentTerm ? (
          <Section
            id="enrolled"
            title={currentTerm.label.toLowerCase()}
            note={`${formatPhase(currentTerm.phase)} · ${formatShortDate(currentTerm.starts)} – ${formatShortDate(currentTerm.ends)} · weekly due mon 4am et · ${currentTerm.late_days_used}/${currentTerm.late_days_budget} late days used`}
          >
            <ol className="m-0 list-none space-y-4 p-0">
              {currentTerm.courses.map((course) => {
                const citation =
                  courseCitation(course.id) || course.institution;
                const progress = `${course.graded_count} of ${course.total_units} weeks`;
                const nextUnit = course.next_unlocked_unit
                  ? `next ${course.next_unlocked_unit}`
                  : "term complete";
                const facts = [
                  citation,
                  `${course.credits} cr`,
                  progress,
                  nextUnit,
                  course.stream_count > 0
                    ? `${course.stream_count} streamed`
                    : "",
                ].filter(Boolean);

                return (
                  <li key={course.id}>
                    <CourseRow
                      href={`/syllabus/${course.id}`}
                      title={humanName(course)}
                      track={gradeLabel(course)}
                      trackTone={courseTrackTone(course)}
                      meta={
                        <>
                          {facts.join(" · ")}
                          {course.missed_count > 0 ? (
                            <>
                              {" · "}
                              <span className="text-danger">
                                {course.missed_count} missed
                              </span>
                            </>
                          ) : null}
                        </>
                      }
                    />
                  </li>
                );
              })}
            </ol>
          </Section>
        ) : null}

        <Section
          id="transcript"
          title="transcript"
          note="weeks 1–2 add/drop · weeks 3–6 withdraw (W) · after week 6 locked (below 60% stamps F)"
        >
          <TranscriptList terms={transcript.terms} />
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
