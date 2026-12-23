"use client";

import { Fragment } from "react";
import { changeSummary, draftDiff, type DiffRun } from "@/utils/draftDiff";

// Loaded only when the changes view opens, so @lukeed/diff never reaches
// the editor's first load or any public page.
export default function DraftDiffView({
  saved,
  draft,
}: {
  saved: string;
  draft: string;
}) {
  const diff = draftDiff(saved, draft);
  return (
    <div className="px-4 sm:px-8 pt-10 pb-16">
      <p className="mb-6 text-pretty flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs text-meta tabular-nums">
        <span>changes since last save</span>
        <span>{changeSummary(diff)}</span>
      </p>
      <div className="draft-diff p-4 font-serif text-lg leading-relaxed whitespace-pre-wrap break-words text-primary">
        {diff.runs.map((run, index) => (
          <Fragment key={index}>{renderRun(run)}</Fragment>
        ))}
      </div>
    </div>
  );
}

function renderRun(run: DiffRun) {
  if (run.kind === "same") return run.text;
  // Blank lines around a changed paragraph stay unmarked, so a strike or
  // underline never runs across empty space.
  const [, lead = "", core = "", tail = ""] =
    /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text) ?? [];
  const mark =
    run.kind === "removed" ? (
      <del className="text-danger decoration-danger/70">{core}</del>
    ) : (
      <ins className="text-success underline decoration-success/60 underline-offset-4">
        {core}
      </ins>
    );
  return (
    <>
      {lead}
      {core && mark}
      {tail}
    </>
  );
}
