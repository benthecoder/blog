"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { draftQueue } from "@/utils/adminDraftQueue";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import {
  buildMonthCells,
  formatMonthParam,
  indexCalendarPosts,
  monthName,
  parseMonthParam,
  shiftMonth,
  type CalendarPost,
  type MonthKey,
} from "./calendarModel";

interface CalendarViewProps {
  posts: CalendarPost[];
}

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export default function CalendarView({ posts }: CalendarViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [today] = useState(() => new Date());

  const [currentMonth, setCurrentMonth] = useState<MonthKey>(() =>
    parseMonthParam(searchParams.get("month"), today)
  );

  const { year, month } = currentMonth;
  const monthParam = formatMonthParam(year, month);

  const syncMonthUrl = useCallback((next: MonthKey) => {
    const param = formatMonthParam(next.year, next.month);
    const url = new URL(window.location.href);
    if (url.searchParams.get("month") !== param) {
      url.searchParams.set("month", param);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }, []);

  const goToMonth = useCallback(
    (next: MonthKey) => {
      setCurrentMonth(next);
      syncMonthUrl(next);
    },
    [syncMonthUrl]
  );

  const prevMonth = useCallback(
    () => goToMonth(shiftMonth(year, month, -1)),
    [goToMonth, year, month]
  );

  const nextMonth = useCallback(
    () => goToMonth(shiftMonth(year, month, 1)),
    [goToMonth, year, month]
  );

  const goToToday = useCallback(
    () => goToMonth({ year: today.getFullYear(), month: today.getMonth() }),
    [goToMonth, today]
  );

  const { byDate, draftMonths, nonDailyDrafts } = useMemo(
    () => indexCalendarPosts(posts, today.getFullYear()),
    [posts, today]
  );

  const drafts = useMemo(() => draftQueue(posts), [posts]);
  const oldest = drafts[0];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft" || event.key === "h") {
        event.preventDefault();
        prevMonth();
      } else if (event.key === "ArrowRight" || event.key === "l") {
        event.preventDefault();
        nextMonth();
      } else if (event.key === "t") {
        event.preventDefault();
        goToToday();
      } else if (event.key === "c" && oldest) {
        event.preventDefault();
        router.push(`/admin/edit/${encodeURIComponent(oldest.slug)}`);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [prevMonth, nextMonth, goToToday, oldest, router]);

  const datedPosts = useMemo(
    () =>
      [...byDate.entries()]
        .filter(([key]) => key.startsWith(`${monthParam}-`))
        .map(([, post]) => post),
    [byDate, monthParam]
  );
  const monthDrafts = datedPosts.filter((post) => post.isDraft);
  const monthPublished = datedPosts.length - monthDrafts.length;

  const calendarDays = useMemo(
    () => buildMonthCells(year, month),
    [year, month]
  );

  const isToday = (day: number) =>
    day === today.getDate() &&
    month === today.getMonth() &&
    year === today.getFullYear();

  return (
    <div className="mx-auto max-w-5xl">
      <section
        aria-label="Writing progress"
        className="mb-8 border-b border-line pb-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div>
            <p className="text-xl text-accent tabular-nums">
              {drafts.length} drafts left
            </p>
            <p className="mt-1 text-xs text-meta tabular-nums">
              {monthDrafts.length} this month · {monthPublished} published
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm">
            {oldest && (
              <Link
                href={`/admin/edit/${encodeURIComponent(oldest.slug)}`}
                className="focus-ring min-h-11 inline-flex items-center text-accent underline underline-offset-4"
                title="Continue oldest draft (c)"
              >
                continue oldest draft →
              </Link>
            )}
            <Link
              href="/admin/edit/new"
              className="focus-ring min-h-11 inline-flex items-center text-meta hover:text-accent transition-colors"
            >
              new undated draft →
            </Link>
          </div>
        </div>

        <div className="w-full">
          <progress
            aria-label="Published entries this month"
            max={Math.max(datedPosts.length, 1)}
            value={datedPosts.length > 0 ? monthPublished : 0}
            className={cx(
              "block h-1.5 w-full accent-accent",
              datedPosts.length === 0 && "opacity-25"
            )}
          />
          <p className="mt-2 text-xs text-meta tabular-nums">
            {datedPosts.length > 0
              ? `${monthPublished} of ${datedPosts.length} entries published this month`
              : "no entries this month"}
          </p>
        </div>

        {draftMonths.length > 0 && (
          <nav
            aria-label="Months with drafts"
            className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
          >
            <span className="text-meta">draft months:</span>
            {draftMonths.map((item) => {
              const active = item.key === monthParam;
              return (
                <Button
                  key={item.key}
                  size="sm"
                  variant="quiet"
                  aria-current={active ? "date" : undefined}
                  onClick={() =>
                    goToMonth({ year: item.year, month: item.month })
                  }
                  className={cx(
                    "tabular-nums",
                    active
                      ? "text-accent underline underline-offset-4"
                      : "text-meta hover:text-accent"
                  )}
                >
                  {item.label} ({item.count})
                </Button>
              );
            })}
          </nav>
        )}
      </section>

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-3xl font-light tracking-wide text-accent tabular-nums">
          {monthName(month)} {year}
        </h2>
        <div className="flex gap-3">
          <Button
            variant="outline"
            aria-label="Previous month"
            title="Previous month (←)"
            onClick={prevMonth}
          >
            ←
          </Button>
          <Button
            variant="outline"
            title="Current month (t)"
            onClick={goToToday}
          >
            今日
          </Button>
          <Button
            variant="outline"
            aria-label="Next month"
            title="Next month (→)"
            onClick={nextMonth}
          >
            →
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-3">
        {DAY_NAMES.map((day) => (
          <div
            key={day}
            className="pb-3 text-center text-xs font-light tracking-wider text-meta uppercase"
          >
            {day}
          </div>
        ))}

        {calendarDays.map((day, index) => {
          if (day === null) {
            return (
              <div
                key={`empty-${index}`}
                aria-hidden="true"
                className="h-20 sm:h-28"
              />
            );
          }

          const dd = String(day).padStart(2, "0");
          const dateKey = `${monthParam}-${dd}`;
          const post = byDate.get(dateKey);
          const isTodayDate = isToday(day);
          const isDraft = Boolean(post?.isDraft);
          const href = post
            ? `/admin/edit/${encodeURIComponent(post.slug)}?month=${monthParam}`
            : `/admin/edit/new?date=${dateKey}&month=${monthParam}`;

          return (
            <Link
              key={day}
              href={href}
              className={cx(
                "focus-ring h-20 sm:h-28 border rounded-xs p-1.5 sm:p-3 flex flex-col items-start justify-between overflow-hidden transition-[border-color,box-shadow] hover:border-accent hover:shadow-xs",
                isTodayDate
                  ? "border-accent bg-raised shadow-xs"
                  : isDraft
                    ? "border-dashed border-accent bg-accent/5"
                    : post
                      ? "border-line bg-surface"
                      : "border-line bg-raised/60"
              )}
            >
              <div className="flex w-full items-start justify-between">
                <span
                  className={cx(
                    "text-sm tabular-nums",
                    isTodayDate
                      ? "font-medium text-accent"
                      : post
                        ? "font-light text-accent"
                        : "font-light text-meta"
                  )}
                >
                  {day}
                </span>
                {isDraft ? (
                  <span className="text-2xs font-medium uppercase tracking-wide text-accent">
                    draft
                  </span>
                ) : !post ? (
                  <span className="text-xs text-meta opacity-60">+</span>
                ) : null}
              </div>

              {post && (
                <p className="line-clamp-2 w-full text-left text-xs font-light text-primary">
                  {post.title}
                </p>
              )}
            </Link>
          );
        })}
      </div>

      {nonDailyDrafts.length > 0 && (
        <section
          aria-label="Non-daily drafts"
          className="mt-10 border-t border-line pt-6"
        >
          <h3 className="eyebrow mb-3">non-daily drafts</h3>
          <ul className="space-y-1.5 text-sm">
            {nonDailyDrafts.map((post) => (
              <li key={post.slug} className="flex items-baseline gap-4">
                <span className="w-24 shrink-0 text-xs text-meta tabular-nums">
                  {post.date}
                </span>
                <Link
                  href={`/admin/edit/${encodeURIComponent(post.slug)}`}
                  className="focus-ring text-accent hover:underline underline-offset-4"
                >
                  {post.title || post.slug}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
