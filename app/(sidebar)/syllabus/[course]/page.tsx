import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cx } from "@/components/ui/cx";
import { pageMetadata } from "@/utils/pageMetadata";
import {
  allCourseIds,
  catalogItem,
  courseCitation,
  courseUrl,
  hoursLabel,
  humanName,
  mergedCourse,
} from "@/lib/curriculum";
import { plain } from "@/lib/syllabus";
import {
  courseRecordsInTranscript,
  formatShortDate,
  gradeLabel,
  loadTranscript,
  type TranscriptUnit,
} from "@/lib/transcript";

type Params = Promise<{ course: string }>;

export function generateStaticParams() {
  return allCourseIds().map((id) => ({ course: id }));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { course: id } = await params;
  const course = mergedCourse(id);
  if (!course) return pageMetadata({ title: "syllabus", path: "/syllabus" });
  return pageMetadata({
    title: humanName(course),
    description: plain(course.title || humanName(course)),
    path: `/syllabus/${id}`,
  });
}

function unitStatusTone(unit: TranscriptUnit): string {
  if (unit.status === "missed") return "font-bold text-danger";
  if (unit.status === "graded" || unit.status === "graded_late") {
    return unit.letter === "F" ? "font-bold text-danger" : "text-success";
  }
  return "text-muted";
}

function unitStatusLabel(unit: TranscriptUnit): string {
  if (unit.status === "missed") return "missed (F)";
  if (unit.status === "graded_late") {
    return `${unit.letter ?? ""} (late)`.trim();
  }
  if (unit.status === "graded") return unit.letter ?? "graded";
  return `due ${formatShortDate(unit.due_at)}`;
}

export default async function CoursePage({ params }: { params: Params }) {
  const { course: id } = await params;
  const course = mergedCourse(id);
  const transcript = await loadTranscript();
  const records = courseRecordsInTranscript(transcript, id);
  const activeRecord =
    records.find((r) => r.course.units.length > 0) ?? records[0];

  if (!course && !activeRecord) notFound();

  const displayCourse = course ?? {
    id,
    title: activeRecord?.course.title,
    short_title: activeRecord?.course.short_title,
  };
  const catalog = catalogItem(id);
  const url = activeRecord?.course.url || courseUrl(id);
  const hours = hoursLabel(id);
  const citation = courseCitation(id) || activeRecord?.course.institution || "";
  const recommenders = catalog?.recommended_by || [];
  const liveUnits = activeRecord?.course.units ?? [];
  const legacyUnits = course?.units ?? [];
  const weakConcepts = activeRecord?.course.weak_concepts ?? [];

  return (
    <article className="prose">
      <p className="not-prose mb-6 text-sm">
        <Link href="/syllabus">syllabus</Link>
      </p>
      <p className="not-prose m-0 text-sm text-muted">
        {citation}
        {hours ? `${citation ? " · " : ""}${hours}` : ""}
      </p>
      <h1>{humanName(displayCourse)}</h1>
      {url ? (
        <p>
          <a href={url}>official course page</a>
        </p>
      ) : null}

      {records.length > 0 ? (
        <section className="not-prose mt-8 space-y-2 text-sm text-muted">
          {records.map(({ term, course: tc }) => {
            const isFail = tc.status === "failed" || tc.letter === "F";
            return (
              <p key={term.term} className="m-0 tabular-nums">
                <span className="text-primary">{term.label.toLowerCase()}</span>
                {` · ${tc.credits} cr · ${tc.graded_count} of ${tc.total_units} weeks · `}
                <span className={isFail ? "font-bold text-danger" : undefined}>
                  {gradeLabel(tc)}
                </span>
                {tc.missed_count > 0 ? (
                  <span className="text-danger">{` · ${tc.missed_count} missed`}</span>
                ) : null}
              </p>
            );
          })}
          {activeRecord?.course.deliverable ? (
            <p className="m-0 text-muted">{activeRecord.course.deliverable}</p>
          ) : null}
        </section>
      ) : null}

      {catalog?.why_canonical ? (
        <>
          <h2>why this</h2>
          <p>{plain(catalog.why_canonical)}</p>
        </>
      ) : null}

      {recommenders.length > 0 ? (
        <>
          <h2>recommended by</h2>
          <ul>
            {recommenders.map((row) => (
              <li key={row.name}>
                {row.url ? <a href={row.url}>{row.name}</a> : row.name}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h2>weekly syllabus</h2>
      {liveUnits.length > 0 ? (
        <ol className="not-prose m-0 list-none space-y-4 p-0">
          {liveUnits.map((unit) => {
            const isNext = activeRecord?.course.next_unlocked_unit === unit.id;
            return (
              <li key={unit.id} className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <span className="text-base text-primary">
                    {`week ${unit.week}: ${plain(unit.title)}`}
                    {isNext ? (
                      <span className="ml-2 text-xs text-accent">next</span>
                    ) : null}
                  </span>
                  <span
                    className={cx("text-sm tabular-nums", unitStatusTone(unit))}
                  >
                    {unitStatusLabel(unit)}
                  </span>
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted">
                  {unit.lectures.map((lec, idx) =>
                    lec.url ? (
                      <a key={`${unit.id}-lec-${idx}`} href={lec.url}>
                        {lec.n != null ? `lecture ${lec.n}` : lec.title}
                      </a>
                    ) : null
                  )}
                  {unit.problem_sets.map((ps) =>
                    ps.problems_url ? (
                      <a key={`${unit.id}-${ps.id}`} href={ps.problems_url}>
                        {ps.title.toLowerCase()}
                      </a>
                    ) : null
                  )}
                  {unit.stream_url ? (
                    <a href={unit.stream_url}>stream vod</a>
                  ) : null}
                  {unit.post_url ? <a href={unit.post_url}>notes</a> : null}
                  {unit.artifact_url ? (
                    <a href={unit.artifact_url}>scan</a>
                  ) : null}
                </div>

                {unit.notes ? (
                  <p className="m-0 text-sm text-muted">{unit.notes}</p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : legacyUnits.length > 0 ? (
        <ul>
          {legacyUnits.map((unit) => (
            <li key={unit.id || unit.title}>
              {plain(unit.title || unit.id || "unit")}
            </li>
          ))}
        </ul>
      ) : (
        <p>No units scheduled yet.</p>
      )}

      {weakConcepts.length > 0 ? (
        <>
          <h2>weak concepts</h2>
          <ul>
            {weakConcepts.map((concept) => (
              <li key={concept}>{concept}</li>
            ))}
          </ul>
        </>
      ) : null}
    </article>
  );
}
