import { Fragment } from "react";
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

function unitNumTone(unit: TranscriptUnit, isNext: boolean): string {
  if (unit.status === "missed") return "font-bold text-danger";
  if (isNext) return "font-bold text-accent";
  if (unit.status === "graded" || unit.status === "graded_late") {
    return unit.letter === "F" ? "font-bold text-danger" : "text-primary";
  }
  return "text-muted";
}

function unitStatusTone(unit: TranscriptUnit): string {
  if (unit.status === "missed") return "font-bold text-danger";
  if (unit.status === "graded" || unit.status === "graded_late") {
    return unit.letter === "F"
      ? "font-bold text-danger"
      : "font-bold text-success";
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

function unitLinks(unit: TranscriptUnit): { label: string; href: string }[] {
  const links: { label: string; href: string }[] = [];
  for (const lec of unit.lectures) {
    if (!lec.url) continue;
    links.push({
      label: lec.n != null ? `lecture ${lec.n}` : lec.title.toLowerCase(),
      href: lec.url,
    });
  }
  for (const ps of unit.problem_sets) {
    if (!ps.problems_url) continue;
    links.push({ label: ps.title.toLowerCase(), href: ps.problems_url });
  }
  if (unit.stream_url) {
    links.push({ label: "stream vod", href: unit.stream_url });
  }
  if (unit.post_url) {
    links.push({ label: "notes", href: unit.post_url });
  }
  if (unit.artifact_url) {
    links.push({ label: "scan", href: unit.artifact_url });
  }
  return links;
}

export default async function CoursePage({ params }: { params: Params }) {
  const { course: id } = await params;
  const course = mergedCourse(id);
  const transcript = await loadTranscript();
  const records = courseRecordsInTranscript(transcript, id);
  const activeRecord =
    records.find((r) => r.course.units.length > 0) ?? records[0];
  const priorRecords = records.filter((r) => r !== activeRecord);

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
  const instructor =
    activeRecord?.course.instructor || catalog?.instructor || "";
  const credits = activeRecord?.course.credits;
  const eyebrowFacts = [
    citation,
    instructor,
    credits ? `${credits} credits` : hours,
  ].filter(Boolean);

  const recommenders = catalog?.recommended_by || [];
  const liveUnits = activeRecord?.course.units ?? [];
  const legacyUnits = course?.units ?? [];
  const weakConcepts = activeRecord?.course.weak_concepts ?? [];

  const isActiveFail =
    activeRecord?.course.status === "failed" ||
    activeRecord?.course.letter === "F";

  return (
    <article className="prose">
      <p className="not-prose mb-6 text-sm text-muted">
        <Link href="/syllabus">← syllabus</Link>
      </p>

      {eyebrowFacts.length > 0 ? (
        <p className="not-prose m-0 text-sm text-muted">
          {eyebrowFacts.join(" · ")}
        </p>
      ) : null}

      <h1>{humanName(displayCourse)}</h1>

      {url ? (
        <p className="not-prose mt-2 text-sm">
          <a href={url}>official course page</a>
        </p>
      ) : null}

      {activeRecord ? (
        <section className="not-prose mt-6 space-y-1 text-sm text-muted tabular-nums">
          <p className="m-0">
            <span className="text-primary">
              {activeRecord.term.label.toLowerCase()}
            </span>
            {activeRecord.course.status === "withdrawn"
              ? " · withdrawn (W)"
              : ` · ${activeRecord.course.graded_count} of ${activeRecord.course.total_units} weeks · `}
            {activeRecord.course.status !== "withdrawn" ? (
              <span
                className={isActiveFail ? "font-bold text-danger" : undefined}
              >
                {gradeLabel(activeRecord.course)}
              </span>
            ) : null}
            {activeRecord.course.missed_count > 0 ? (
              <span className="font-bold text-danger">
                {` · ${activeRecord.course.missed_count} missed`}
              </span>
            ) : null}
          </p>
          {activeRecord.course.deliverable ? (
            <p className="m-0">{activeRecord.course.deliverable}</p>
          ) : null}
          {priorRecords.length > 0 ? (
            <p className="m-0 text-xs">
              {`previously: ${priorRecords
                .map(
                  (r) =>
                    `${r.term.label.toLowerCase()} (${gradeLabel(r.course)})`
                )
                .join(", ")}`}
            </p>
          ) : null}
        </section>
      ) : null}

      {liveUnits.length > 0 ? (
        <>
          <h2>weekly syllabus</h2>
          <ol className="not-prose m-0 list-none space-y-5 p-0">
            {liveUnits.map((unit) => {
              const isNext =
                activeRecord?.course.next_unlocked_unit === unit.id;
              const links = unitLinks(unit);
              return (
                <li
                  key={unit.id}
                  className="grid grid-cols-[2rem_minmax(0,1fr)] items-baseline gap-x-2"
                >
                  <span
                    className={cx(
                      "text-sm tabular-nums",
                      unitNumTone(unit, isNext)
                    )}
                  >
                    {String(unit.week).padStart(2, "0")}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="text-base text-primary">
                        {plain(unit.title)}
                      </span>
                      <span
                        className={cx(
                          "text-sm tabular-nums whitespace-nowrap",
                          unitStatusTone(unit)
                        )}
                      >
                        {unitStatusLabel(unit)}
                      </span>
                    </div>

                    {links.length > 0 ? (
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted">
                        {links.map((item, idx) => (
                          <Fragment key={`${unit.id}-${item.label}-${idx}`}>
                            {idx > 0 ? <span aria-hidden="true">·</span> : null}
                            <a
                              href={item.href}
                              className="text-muted no-underline hover:text-accent hover:underline focus-ring"
                            >
                              {item.label}
                            </a>
                          </Fragment>
                        ))}
                      </div>
                    ) : null}

                    {unit.notes ? (
                      <p className="m-0 text-sm text-muted">{unit.notes}</p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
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

      {liveUnits.length === 0 ? (
        <>
          <h2>units</h2>
          {legacyUnits.length > 0 ? (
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
        </>
      ) : null}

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
