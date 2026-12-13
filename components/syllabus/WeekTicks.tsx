import { cx } from "@/components/ui/cx";
import type { TranscriptUnit } from "@/lib/transcript";

function tickClass(unit: TranscriptUnit, isNext: boolean): string {
  if (unit.status === "missed") return "h-2.5 bg-danger";
  if (unit.status === "graded" || unit.status === "graded_late") {
    return unit.letter === "F" ? "h-2.5 bg-danger" : "h-2.5 bg-primary";
  }
  if (isNext) return "h-3 bg-accent";
  return "h-2 bg-line";
}

/**
 * Quiet notebook tally strip for a course's weekly units: one hairline ink
 * stroke per week, with red ink for missed work and accent ink for the next
 * unlocked unit.
 */
export default function WeekTicks({
  units,
  nextUnitId,
}: {
  units: TranscriptUnit[];
  nextUnitId: string | null;
}) {
  if (units.length === 0) return null;
  const done = units.filter(
    (u) => u.status === "graded" || u.status === "graded_late"
  ).length;
  const missed = units.filter((u) => u.status === "missed").length;
  const summary = [
    `${done} of ${units.length} weeks graded`,
    missed > 0 ? `${missed} missed` : "",
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <span
      role="img"
      aria-label={summary}
      className="inline-flex items-end gap-1 align-middle"
    >
      {units.map((unit) => (
        <span
          key={unit.id}
          title={`week ${unit.week}: ${unit.status}`}
          className={cx(
            "inline-block w-0.5 rounded-xs",
            tickClass(unit, unit.id === nextUnitId)
          )}
        />
      ))}
    </span>
  );
}
