import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { Section } from "@/components/layout/Section";
import ActivityHeatmap from "@/components/syllabus/ActivityHeatmap";
import CourseRow from "@/components/syllabus/CourseRow";
import EnrolledSchedule from "@/components/syllabus/EnrolledSchedule";
import {
  SESSION_HOURS,
  UP_NEXT,
  courseCitation,
  humanName,
  mergedCourse,
} from "@/lib/curriculum";
import { data, plain } from "@/lib/syllabus";

export const metadata: Metadata = pageMetadata({
  title: "syllabus",
  description: "my RL gym: a place to train how I think",
  path: "/syllabus",
});

function countClass(n: number) {
  return n > 0 ? "text-danger" : undefined;
}

// Sections run in time order: what I have done, what I am taking, what
// comes next, then everything else.
export default function SyllabusPage() {
  const due = data.review?.due || [];
  const weak = data.review?.weak || [];
  const totals = data.totals || { hours: 0, sessions: 0, courses: 0 };
  const hours = totals.hours ?? 0;
  const sessions = totals.sessions ?? 0;
  const courses = totals.courses ?? 0;
  const late = totals.late ?? 0;
  const missed = totals.missed ?? 0;
  const streak = totals.streak ?? 0;
  const hasHeatmap = (data.activity || []).some((day) => day.level > 0);
  const hasCounts = hours > 0 || sessions > 0;
  const hasFlags = late > 0 || missed > 0 || streak > 0;
  const hasReview = due.length > 0 || weak.length > 0;
  const hasProgress = hasHeatmap || hasCounts || hasFlags || hasReview;
  const dueLabel = due
    .map((item) => plain(item.title || item.concept_id))
    .filter(Boolean)
    .join(", ");
  const weakLabel = weak
    .map((item) => plain(item.title || item.concept_id))
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <article className="prose max-w-measure leading-normal">
        <h1>syllabus</h1>
        <p>
          my RL gym: I put in the reps, read the reward signal, and train how I
          think. <Link href={`/syllabus/about`}>learn more</Link>. the weekly
          record for Stat 110 and Alchemy is on{" "}
          <Link href="/learning">learning</Link>
        </p>
      </article>
      {!hasProgress ? (
        <p className="mt-6 mb-0 text-sm">
          <Link
            href="/syllabus/all#map"
            className="text-accent text-muted hover:underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
          >
            knowledge map →
          </Link>
        </p>
      ) : null}

      <div className="mt-12 space-y-12">
        {hasProgress ? (
          <Section
            id="progress"
            title="progress"
            more={[{ href: `/syllabus/all#map`, label: "knowledge map" }]}
          >
            <ActivityHeatmap />
            {hasCounts || hasFlags || hasReview ? (
              <div
                className={
                  hasHeatmap
                    ? "mt-4 space-y-1 text-sm text-muted"
                    : "space-y-1 text-sm text-muted"
                }
              >
                {hasCounts ? (
                  <p className="m-0">
                    {hours} hours · {sessions} sessions
                    {courses > 0 ? ` · ${courses} courses` : ""}
                  </p>
                ) : null}
                {hasFlags ? (
                  <p className="m-0">
                    {late > 0 ? (
                      <span className={countClass(late)}>{late} late</span>
                    ) : null}
                    {late > 0 && (missed > 0 || streak > 0) ? " · " : null}
                    {missed > 0 ? (
                      <span className={countClass(missed)}>
                        {missed} missed
                      </span>
                    ) : null}
                    {missed > 0 && streak > 0 ? " · " : null}
                    {streak > 0 ? `streak ${streak}` : null}
                  </p>
                ) : null}
                {hasReview ? (
                  <p className="m-0">
                    {[
                      dueLabel ? `review: ${dueLabel}` : null,
                      weakLabel ? `weak concepts: ${weakLabel}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                ) : null}
              </div>
            ) : null}
          </Section>
        ) : null}

        <Section
          id="enrolled"
          title="enrolled this semester"
          note={`weeknights, ${SESSION_HOURS}, each due by 11:59pm that night`}
        >
          <EnrolledSchedule />
        </Section>

        <Section
          id="up-next"
          title="up next"
          more={[{ href: `/syllabus/all`, label: "all courses" }]}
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
