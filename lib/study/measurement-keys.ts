import type { Mark } from "@/lib/study/measurement-contract";

export function keyStats(marks: Mark[]): { intervals: number[]; meanMs: number | null } {
  const intervals: number[] = [];
  let prev: number | null = null;
  for (const m of marks) {
    if (
      m.kind === "blur" ||
      m.kind === "hidden" ||
      m.kind === "bulk" ||
      (m.kind === "input" && m.method === "unknown")
    ) {
      prev = null;
    } else if (m.kind === "key") {
      if (prev !== null) intervals.push(m.at - prev);
      prev = m.at;
    }
  }
  const meanMs = intervals.length ? intervals.reduce((sum, ms) => sum + ms, 0) / intervals.length : null;
  return { intervals, meanMs };
}
