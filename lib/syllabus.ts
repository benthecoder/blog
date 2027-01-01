import { z } from "zod";
import fallbackSyllabus from "@/data/syllabus.json";

const courseSchema = z.object({
  title: z.string().min(1),
  author: z.string().optional(),
  url: z.url(),
  note: z.string().optional(),
});

const sessionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(1),
  url: z.url().optional(),
});

export const syllabusSchema = z.object({
  courses: z.array(courseSchema),
  sessions: z.array(sessionSchema).default([]),
});

export type Syllabus = z.infer<typeof syllabusSchema>;

const FALLBACK: Syllabus = syllabusSchema.parse(fallbackSyllabus);
const SYLLABUS_URL =
  "https://raw.githubusercontent.com/benthecoder/learn/main/syllabus.json";
const REVALIDATE_SECONDS = 3600;
const FETCH_TIMEOUT_MS = 5000;

/**
 * Loads the live syllabus from benthecoder/learn on GitHub (hourly ISR, no
 * tokens), falling back to the bundled snapshot if offline or malformed.
 */
export async function loadSyllabus(): Promise<Syllabus> {
  try {
    const res = await fetch(SYLLABUS_URL, {
      next: { revalidate: REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return FALLBACK;
    const json: unknown = await res.json();
    const parsed = syllabusSchema.safeParse(json);
    return parsed.success ? parsed.data : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

export function formatSessionDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(year, month - 1, day)
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toLowerCase();
}
