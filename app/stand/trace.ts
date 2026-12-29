import type { PointerEvent } from "react";

export const traceTasks = ["T2", "T3", "T4", "T6"] as const;
export type TraceTask = (typeof traceTasks)[number];
export type TraceSample = {
  t: number;
  x: number;
  y: number;
  kind: "move" | "down" | "up";
};
export type TraceGeometry = { x: number; y: number; width: number; height: number };
export type TraceSegment = {
  task: TraceTask;
  trial: number;
  frame: { width: number; height: number };
  target: TraceGeometry;
  routeOffsetMs: number;
  samples: TraceSample[];
  truncated: boolean;
};
export type CaptureTrace = (segment: TraceSegment) => void;
export const maxSegmentSamples = 4000;
export const maxSessionSamples = 16000;
export const maxBodyBytes = 1_450_000;
export const skippedSummary = "Skipped";
export const trialLimits: Record<TraceTask, number> = { T2: 6, T3: 1, T4: 2, T6: 12 };
export const timeLimits: Record<TraceTask, number> = { T2: 4500, T3: 15000, T4: 8000, T6: 8000 };

export function geometry(frame: DOMRect, element: DOMRect): TraceGeometry {
  const diagonal = Math.hypot(frame.width, frame.height);
  return {
    x: (element.left + element.width / 2 - frame.left) / diagonal,
    y: (element.top + element.height / 2 - frame.top) / diagonal,
    width: element.width / diagonal,
    height: element.height / diagonal,
  };
}

export function traceSegment(task: TraceTask, trial: number, frame: DOMRect, target: TraceGeometry, routeOffsetMs = 0): TraceSegment {
  const diagonal = Math.hypot(frame.width, frame.height);
  return {
    task, trial, target, routeOffsetMs,
    frame: { width: frame.width / diagonal, height: frame.height / diagonal },
    samples: [], truncated: false,
  };
}

export function sameFrame(segment: TraceSegment, frame: DOMRect) {
  const diagonal = Math.hypot(frame.width, frame.height);
  return Math.abs(frame.width / diagonal - segment.frame.width) < 0.001
    && Math.abs(frame.height / diagonal - segment.frame.height) < 0.001;
}

export function tracePoint(event: PointerEvent, frame: DOMRect, startTime: number, kind: TraceSample["kind"]): TraceSample | undefined {
  if (event.pointerType !== "mouse" || !event.isPrimary || document.hidden) return;
  const x = event.clientX - frame.left;
  const y = event.clientY - frame.top;
  const diagonal = Math.hypot(frame.width, frame.height);
  if (diagonal <= 0 || x < 0 || y < 0 || x > frame.width || y > frame.height) return;
  return {
    t: Math.max(0, Math.round(performance.now() - startTime)),
    x: Math.round((x / diagonal) * 1e6) / 1e6,
    y: Math.round((y / diagonal) * 1e6) / 1e6,
    kind,
  };
}

export function appendSample(segment: TraceSegment, sample: TraceSample | undefined) {
  if (!sample) return;
  if (sample.t > timeLimits[segment.task] || segment.samples.length >= maxSegmentSamples) {
    segment.truncated = true;
    return;
  }
  segment.samples.push(sample);
}
