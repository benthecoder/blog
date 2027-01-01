import type { Metadata } from "next";
import { pageMetadata } from "@/utils/pageMetadata";
import { Section } from "@/components/layout/Section";

export const metadata: Metadata = pageMetadata({
  title: "about this syllabus",
  description:
    "learning RL, electronics, and building things on Saturday nights",
  path: "/syllabus/about",
});

const body = "m-0 text-base leading-relaxed text-pretty text-primary";

export default function SyllabusAboutPage() {
  return (
    <>
      <article className="prose">
        <h1>about</h1>
      </article>
      <figure className="m-0 mt-6">
        <blockquote className="m-0 text-lg italic leading-relaxed text-primary">
          &ldquo;What I cannot create, I do not understand.&rdquo;
        </blockquote>
        <figcaption className="mt-1 text-sm text-muted">
          – Richard Feynman
        </figcaption>
      </figure>

      <div className="mt-12 space-y-12">
        <Section id="why" title="why">
          <p className={body}>
            no twenty-year wishlist of courses I&apos;ll never take. this page
            only lists what I&apos;m actually working through right now — mostly
            reinforcement learning, post-training, and electronics / robotics
            projects I want to build with real hardware.
          </p>
        </Section>

        <Section
          id="how"
          title="how"
          more={[{ href: "/syllabus", label: "syllabus" }]}
        >
          <p className={body}>
            start with a refresher on what I need to know, build toward
            something concrete, and stream the session on Saturday nights. when
            a session happens it goes in the log; when I drop or swap a topic, I
            update the list directly on github.
          </p>
        </Section>
      </div>
    </>
  );
}
