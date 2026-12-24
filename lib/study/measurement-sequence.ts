import type { Mark, Method } from "@/lib/study/measurement-contract";

const ACTIONS = new Set<Mark["kind"]>(["input", "press", "key", "activate"]);
const RESETS = new Set<Mark["kind"]>(["blur", "hidden", "cancel", "bulk"]);

export function sequenceStats(
  marks: Mark[],
  durationMs: number
): {
  transitions: number[];
  methods: Method[];
  reactionMs: number | null;
  hiddenMs: number;
  blurMs: number;
} {
  const transitions: number[] = [];
  const methods: Method[] = [];
  let lastMethod: Method | null = null;
  let prevAt = 0;
  let cueAt: number | null = null;
  let reactionMs: number | null = null;
  let blurStart: number | null = null;
  let hiddenStart: number | null = null;
  let blurMs = 0;
  let hiddenMs = 0;

  for (const m of marks) {
    if (m.kind === "blur" && blurStart === null) blurStart = m.at;
    if (m.kind === "focus" && blurStart !== null) {
      blurMs += m.at - blurStart;
      blurStart = null;
    }
    if (m.kind === "hidden" && hiddenStart === null) hiddenStart = m.at;
    if (m.kind === "visible" && hiddenStart !== null) {
      hiddenMs += m.at - hiddenStart;
      hiddenStart = null;
    }
    if (m.kind === "cue" && cueAt === null) cueAt = m.at;
    else if (cueAt !== null && reactionMs === null && ACTIONS.has(m.kind)) reactionMs = m.at - cueAt;

    if (RESETS.has(m.kind)) {
      lastMethod = null;
    } else if (ACTIONS.has(m.kind)) {
      if (m.method === "unknown") {
        if (m.kind !== "activate") lastMethod = null;
      } else {
        if (lastMethod !== null && lastMethod !== m.method) transitions.push(m.at - prevAt);
        if (methods[methods.length - 1] !== m.method) methods.push(m.method);
        lastMethod = m.method;
      }
    }
    prevAt = m.at;
  }

  if (blurStart !== null) blurMs += Math.max(0, durationMs - blurStart);
  if (hiddenStart !== null) hiddenMs += Math.max(0, durationMs - hiddenStart);
  return { transitions, methods, reactionMs, hiddenMs, blurMs };
}
