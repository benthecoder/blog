import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/utils/pageMetadata";
import { Section } from "@/components/layout/Section";
import { formatSessionDate, loadSyllabus } from "@/lib/syllabus";

export const metadata: Metadata = pageMetadata({
  title: "syllabus",
  description: "what I am actually learning right now",
  path: "/syllabus",
});

export default async function SyllabusPage() {
  const syllabus = await loadSyllabus();

  return (
    <>
      <article className="prose">
        <h1>syllabus</h1>
        <p>
          what I&apos;m actually learning right now — RL, electronics, and
          building things on Saturday nights.{" "}
          <Link href="/syllabus/about">about</Link>
        </p>
      </article>

      <div className="mt-12 space-y-12">
        <Section id="now" title="currently learning">
          <ul className="m-0 list-none space-y-5 p-0">
            {syllabus.courses.map((course) => (
              <li key={course.url}>
                <a
                  href={course.url}
                  className="group block text-primary no-underline focus-ring"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <span className="text-base leading-6 group-hover:text-accent">
                      {course.title}
                    </span>
                    {course.author ? (
                      <span className="text-sm leading-6 text-muted">
                        {course.author}
                      </span>
                    ) : null}
                  </div>
                  {course.note ? (
                    <p className="m-0 mt-0.5 text-sm leading-5 text-muted">
                      {course.note}
                    </p>
                  ) : null}
                </a>
              </li>
            ))}
          </ul>
        </Section>

        {syllabus.sessions.length > 0 ? (
          <Section id="sessions" title="saturday sessions">
            <ul className="m-0 list-none space-y-2.5 p-0">
              {syllabus.sessions.map((session) => (
                <li
                  key={`${session.date}-${session.title}`}
                  className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-3 text-sm"
                >
                  <span className="text-muted tabular-nums">
                    {formatSessionDate(session.date)}
                  </span>
                  {session.url ? (
                    <a
                      href={session.url}
                      className="text-primary no-underline hover:text-accent hover:underline focus-ring"
                    >
                      {session.title}
                    </a>
                  ) : (
                    <span className="text-primary">{session.title}</span>
                  )}
                </li>
              ))}
            </ul>
          </Section>
        ) : null}
      </div>
    </>
  );
}
