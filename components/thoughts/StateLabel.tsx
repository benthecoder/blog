import { cx } from "@/components/ui/cx";

export type LabelState = "idle" | "working" | "done";

/**
 * Stacks every label of a stateful button in one grid cell, so the button
 * keeps the width of its longest label while only the active one shows.
 * The done label opens with a check that draws itself in.
 */
export function StateLabel({
  state,
  idle,
  working,
  done,
}: {
  state: LabelState;
  idle: string;
  working?: string;
  done: string;
}) {
  const labels: { key: LabelState; text: string }[] = [
    { key: "idle", text: idle },
    ...(working ? [{ key: "working" as const, text: working }] : []),
    { key: "done", text: done },
  ];
  return (
    <span aria-hidden="true" className="inline-grid justify-items-center">
      {labels.map(({ key, text }) => {
        const shown = key === state;
        return (
          <span
            key={key}
            className={cx(
              "col-start-1 row-start-1 inline-flex items-center gap-1.5 transition-[opacity,transform,filter] duration-150 ease-out motion-reduce:transition-none",
              shown
                ? "opacity-100 scale-100 blur-none"
                : "opacity-0 scale-[0.8] blur-xs"
            )}
          >
            {key === "done" && <DrawnCheck drawn={shown} />}
            {text}
          </span>
        );
      })}
    </span>
  );
}

function DrawnCheck({ drawn }: { drawn: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <polyline
        points="20 6 9 17 4 12"
        pathLength="1"
        className="state-check"
        data-drawn={drawn ? "true" : "false"}
      />
    </svg>
  );
}
