import type { Measurement } from "@/lib/study/measurement-contract";
import { keyStats } from "./measurement-keys";
import { contactStats } from "./measurement-contact";
import { sequenceStats } from "./measurement-sequence";
import { details } from "./measurement-details";

export type QualityReason = "measured" | "insufficient" | "unknown" | "not_applicable" | "missing";

export function basicSummary(m: Measurement) {
  const keys = keyStats(m.marks);
  const contact = contactStats(m.marks);
  const sequence = sequenceStats(m.marks, m.durationMs);
  let path = 0,
    turns = 0,
    drag = 0,
    travel = 0,
    scroll = 0,
    moves = 0,
    scrolls = 0;
  let pauseMs = 0;
  let prevActiveEnd: number | null = null;
  for (const b of m.buckets) {
    path += b.path;
    turns += b.turns;
    drag += b.drag;
    travel += b.travel;
    scroll += b.scroll;
    moves += b.moves;
    scrolls += b.scrolls;
    if (b.moves > 0 || b.scrolls > 0) {
      if (prevActiveEnd !== null) pauseMs += Math.max(0, b.at - prevActiveEnd);
      prevActiveEnd = b.at + b.ms;
    }
  }
  const seconds = m.durationMs / 1000;
  const speed = moves > 0 && seconds > 0 ? path / seconds : null;
  const scrollSpeed = scrolls > 0 && seconds > 0 ? travel / seconds : null;
  const accelerations: number[] = [];
  for (const [i, b] of m.buckets.entries()) {
    const a = m.buckets[i - 1];
    if (a && a.moves > 0 && b.moves > 0 && b.at === a.at + a.ms && b.ms > 0) {
      const dt = (b.at + b.ms / 2 - (a.at + a.ms / 2)) / 1000;
      accelerations.push((b.path / (b.ms / 1000) - a.path / (a.ms / 1000)) / dt);
    }
  }
  let keyN = 0,
    touchN = 0,
    unkIn = 0,
    unkPress = 0,
    cues = 0;
  for (const mk of m.marks) {
    if (mk.kind === "key") keyN++;
    if (mk.kind === "cue") cues++;
    if (mk.method === "touch") touchN++;
    if (mk.kind === "bulk" || (mk.method === "unknown" && mk.kind === "input")) unkIn++;
    if (mk.method === "unknown" && mk.kind === "press") unkPress++;
  }
  const quality: Record<
    "keyboard" | "motion" | "acceleration" | "touch" | "scroll" | "reaction",
    QualityReason
  > = {
    keyboard:
      keys.meanMs !== null
        ? "measured"
        : keyN > 0
          ? "insufficient"
          : unkIn > 0
            ? "unknown"
            : "not_applicable",
    motion: moves > 0 ? "measured" : "not_applicable",
    acceleration: accelerations.length > 0 ? "measured" : moves > 0 ? "insufficient" : "not_applicable",
    touch:
      contact.touchMs.length > 0
        ? "measured"
        : touchN > 0
          ? "insufficient"
          : unkPress > 0
            ? "unknown"
            : "not_applicable",
    scroll: scrollSpeed !== null ? "measured" : "not_applicable",
    reaction: sequence.reactionMs !== null ? "measured" : cues > 0 ? "insufficient" : "not_applicable",
  };
  return {
    keys,
    contact,
    sequence,
    durationMs: m.durationMs,
    path,
    turns,
    drag,
    travel,
    scroll,
    moves,
    scrolls,
    speed,
    scrollSpeed,
    accelerations,
    pauseMs,
    quality,
  };
}

export function summarize(m: Measurement) {
  const s = basicSummary(m);
  return { ...s, metrics: details(m, s) };
}
