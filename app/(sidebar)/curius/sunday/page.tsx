import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SundayCopy from "@/components/curius/SundayCopy";
import { currentWeekId, loadSundayDraft } from "@/utils/curiusLibrary";
import { pageMetadata } from "@/utils/pageMetadata";

export const metadata: Metadata = pageMetadata({
  title: "sunday links",
  path: "/curius/sunday",
});

export default async function SundayDraftPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const params = await searchParams;
  const weekId = (params.week ?? "").trim() || currentWeekId();
  let draft = null;
  try {
    draft = await loadSundayDraft(weekId);
  } catch {
    draft = null;
  }
  if (!draft) notFound();

  const empty = draft.links.length === 0 && draft.notes.length === 0;

  return (
    <article className="curius-sunday">
      <p className="curius-sunday-back">
        <Link href="/curius">curius</Link>
      </p>
      <h1 className="curius-sunday-title">sunday links #{draft.issue}</h1>
      <p className="curius-sunday-week">{draft.label}</p>
      {empty ? (
        <p className="curius-sunday-empty">nothing this week</p>
      ) : (
        <>
          {draft.links.length ? (
            <ul className="curius-sunday-list">
              {draft.links.map((item) => (
                <li key={item.url} className="curius-sunday-item">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="curius-find-title"
                  >
                    {item.title}
                  </a>
                  {item.thoughts.map((thought, index) => (
                    <p key={`take-${index}`} className="curius-sunday-take">
                      {thought}
                    </p>
                  ))}
                </li>
              ))}
            </ul>
          ) : null}
          {draft.notes.length ? (
            <div className="curius-sunday-notes">
              {draft.notes.map((note, index) => (
                <p key={`note-${index}`} className="curius-sunday-loose">
                  {note}
                </p>
              ))}
            </div>
          ) : null}
        </>
      )}
      <SundayCopy markdown={draft.markdown} />
    </article>
  );
}
