import { z } from "zod";
import fallbackTranscript from "@/data/transcript.json";

const lectureSchema = z.object({
  n: z.number().nullable().optional(),
  title: z.string(),
  url: z.string(),
});

const problemSetSchema = z.object({
  id: z.string(),
  title: z.string(),
  problems_url: z.string(),
  solutions_url: z.string().nullable().optional(),
});

const unitStatusSchema = z.enum([
  "upcoming",
  "graded",
  "graded_late",
  "missed",
]);

const unitRecordSchema = z.object({
  id: z.string(),
  week: z.number().int().positive(),
  title: z.string(),
  due_at: z.string(),
  status: unitStatusSchema,
  raw_score: z.number().nullable(),
  score: z.number().nullable(),
  letter: z.string().nullable(),
  late_days: z.number().int().nonnegative(),
  submitted_at: z.string().nullable(),
  grader: z.string().nullable(),
  stream_url: z.string().nullable(),
  post_url: z.string().nullable(),
  artifact_url: z.string().nullable(),
  notes: z.string().nullable(),
  lectures: z.array(lectureSchema),
  problem_sets: z.array(problemSetSchema),
});

export type TranscriptUnit = z.infer<typeof unitRecordSchema>;

const courseStatusSchema = z.enum([
  "upcoming",
  "in_progress",
  "passed",
  "failed",
  "withdrawn",
]);

const transcriptCourseSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  short_title: z.string(),
  institution: z.string(),
  instructor: z.string(),
  area: z.string(),
  url: z.string(),
  credits: z.number().int().nonnegative(),
  credits_earned: z.number().int().nonnegative(),
  status: courseStatusSchema,
  status_date: z.string().optional(),
  deliverable: z.string().optional(),
  note: z.string().optional(),
  letter: z.string().nullable(),
  gpa_points: z.number().nullable(),
  average_score: z.number().nullable(),
  graded_count: z.number().int().nonnegative(),
  missed_count: z.number().int().nonnegative(),
  total_units: z.number().int().nonnegative(),
  stream_count: z.number().int().nonnegative(),
  post_count: z.number().int().nonnegative(),
  weak_concepts: z.array(z.string()).optional(),
  next_unlocked_unit: z.string().nullable(),
  units: z.array(unitRecordSchema),
});

export type TranscriptCourse = z.infer<typeof transcriptCourseSchema>;

const termPhaseSchema = z.enum([
  "upcoming",
  "add_drop",
  "withdraw_window",
  "locked",
  "completed",
  "withdrawn",
]);

const transcriptTermSchema = z.object({
  term: z.string().min(1),
  label: z.string(),
  starts: z.string(),
  ends: z.string(),
  weeks: z.number().int().positive(),
  add_drop_ends: z.string(),
  withdraw_ends: z.string(),
  phase: termPhaseSchema,
  late_days_budget: z.number().int().nonnegative(),
  late_days_used: z.number().int().nonnegative(),
  dropped_in_add_drop: z.number().int().nonnegative(),
  term_gpa: z.number().nullable(),
  note: z.string(),
  courses: z.array(transcriptCourseSchema),
});

export type TranscriptTerm = z.infer<typeof transcriptTermSchema>;

const standingSchema = z.object({
  label: z.string(),
  max_courses: z.number().int().positive(),
  cumulative_gpa: z.number().nullable(),
  credits_attempted: z.number().int().nonnegative(),
  credits_earned: z.number().int().nonnegative(),
  total_streams: z.number().int().nonnegative(),
  total_posts: z.number().int().nonnegative(),
  weak_concepts: z.array(z.string()),
});

export const transcriptSchema = z.object({
  schema_version: z.number().int().positive(),
  generated_at: z.string(),
  as_of: z.string(),
  timezone: z.string(),
  standing: standingSchema,
  current_term: z.string().nullable(),
  terms: z.array(transcriptTermSchema),
});

export type Transcript = z.infer<typeof transcriptSchema>;

const FALLBACK: Transcript = transcriptSchema.parse(fallbackTranscript);
const LEARN_TRANSCRIPT_URL =
  "https://api.github.com/repos/benthecoder/learn/contents/derived/transcript.json";
const REVALIDATE_SECONDS = 3600;

/**
 * Loads the live registrar transcript from benthecoder/learn when
 * LEARN_GITHUB_TOKEN is configured, falling back to the bundled snapshot.
 */
export async function loadTranscript(): Promise<Transcript> {
  const token = process.env.LEARN_GITHUB_TOKEN;
  if (!token) return FALLBACK;

  try {
    const res = await fetch(LEARN_TRANSCRIPT_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github.raw+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      next: { revalidate: REVALIDATE_SECONDS },
    });
    if (!res.ok) return FALLBACK;
    const json: unknown = await res.json();
    const parsed = transcriptSchema.safeParse(json);
    return parsed.success ? parsed.data : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

export function currentTermOf(transcript: Transcript): TranscriptTerm | null {
  if (!transcript.current_term) return null;
  return (
    transcript.terms.find((term) => term.term === transcript.current_term) ??
    null
  );
}

export function courseRecordsInTranscript(
  transcript: Transcript,
  courseId: string
): { term: TranscriptTerm; course: TranscriptCourse }[] {
  const hits: { term: TranscriptTerm; course: TranscriptCourse }[] = [];
  for (const term of transcript.terms) {
    const course = term.courses.find((c) => c.id === courseId);
    if (course) hits.push({ term, course });
  }
  return hits;
}

export function formatGpa(gpa: number | null): string {
  return gpa == null ? "—" : gpa.toFixed(2);
}

const PHASE_LABELS: Record<TranscriptTerm["phase"], string> = {
  upcoming: "upcoming",
  add_drop: "add/drop open",
  withdraw_window: "withdraw window",
  locked: "locked in",
  completed: "completed",
  withdrawn: "withdrawn",
};

export function formatPhase(phase: TranscriptTerm["phase"]): string {
  return PHASE_LABELS[phase];
}

export function formatShortDate(iso: string): string {
  const datePart = iso.slice(0, 10);
  const [year, month, day] = datePart.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day)
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toLowerCase();
}

export function gradeLabel(course: TranscriptCourse): string {
  if (course.letter) return course.letter;
  if (course.status === "withdrawn") return "W";
  if (course.status === "upcoming") return "upcoming";
  return "in progress";
}
