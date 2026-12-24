import type { Mark, Method } from "@/lib/study/measurement-contract";

export interface ContactStats {
  durations: number[];
  cancelled: number;
  activations: number;
  touchMs: number[];
}

export function contactStats(marks: Mark[]): ContactStats {
  const open = new Map<Method, number>();
  const durations: number[] = [];
  const touchMs: number[] = [];
  let cancelled = 0;
  let activations = 0;

  for (const m of marks) {
    if (m.kind === "press") {
      open.set(m.method, m.at);
    } else if (m.kind === "release") {
      const start = open.get(m.method);
      if (start !== undefined) {
        open.delete(m.method);
        const ms = m.at - start;
        durations.push(ms);
        if (m.method === "touch") touchMs.push(ms);
      }
    } else if (m.kind === "cancel") {
      if (open.delete(m.method)) cancelled++;
    } else if (m.kind === "blur" || m.kind === "hidden") {
      cancelled += open.size;
      open.clear();
    } else if (m.kind === "activate") {
      activations++;
    }
  }

  return { durations, cancelled, activations, touchMs };
}
