import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";
import {
  validMeasurement,
  type Measurement,
  type Method,
} from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import type { MeasurementLoss } from "@/lib/study/measurement-transport";
import { hasKeys } from "@/lib/study/fields";

export type Boundary = {
  readonly studySessionId: string;
  readonly operationId: string;
  readonly assessmentId: string;
  readonly taskId: StudyTaskId;
  readonly assessedAtMs: number;
  readonly seq: number;
  readonly loss: MeasurementLoss | "missing" | null;
  readonly featureVersion: "behavior-v2";
};

type RawMetrics = ReturnType<typeof summarize>["metrics"];
type DeepReadonly<T> = T extends object
  ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
  : T;

export type FrozenEvidence = {
  readonly boundary: Boundary;
  readonly metrics: DeepReadonly<RawMetrics> | null;
  readonly methods: readonly Method[];
  readonly keyIntervals: number;
  readonly activeMoveBuckets: number;
  readonly activeScrollBuckets: number;
  readonly visibleMs: number;
  readonly independentActions: number;
  readonly transitionCount: number;
};

const KEYS = [
  "studySessionId",
  "operationId",
  "assessmentId",
  "taskId",
  "assessedAtMs",
  "seq",
  "loss",
  "featureVersion",
];
const LOSSES = [
  "oversize",
  "timeout",
  "network",
  "visit_limit",
  "rejected",
  "missing",
];
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

const isId = (v: unknown): v is string => typeof v === "string" && ID_RE.test(v);
const isNonNegInt = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
const isTaskId = (v: unknown): v is StudyTaskId =>
  typeof v === "string" && STUDY_TASKS.some((t) => t === v);
const isLoss = (v: unknown): v is MeasurementLoss | "missing" =>
  typeof v === "string" && LOSSES.some((l) => l === v);

export function parseBoundary(raw: unknown): Boundary | null {
  if (!hasKeys(raw, KEYS)) return null;
  if (
    !isId(raw.studySessionId) ||
    !isId(raw.operationId) ||
    !isId(raw.assessmentId) ||
    !isTaskId(raw.taskId) ||
    !isNonNegInt(raw.assessedAtMs) ||
    !isNonNegInt(raw.seq) ||
    raw.featureVersion !== "behavior-v2"
  ) {
    return null;
  }
  const loss = isLoss(raw.loss) ? raw.loss : null;
  if (raw.seq === 0 ? loss === null : raw.loss !== null) return null;
  return {
    studySessionId: raw.studySessionId,
    operationId: raw.operationId,
    assessmentId: raw.assessmentId,
    taskId: raw.taskId,
    assessedAtMs: raw.assessedAtMs,
    seq: raw.seq,
    loss,
    featureVersion: raw.featureVersion,
  };
}

function visibleDuration(m: Measurement): number {
  const spans: [number, number][] = [];
  let hidden: number | null = null;
  let blur: number | null = null;
  for (const mk of m.marks) {
    if (mk.kind === "hidden" && hidden === null) hidden = mk.at;
    else if (mk.kind === "visible" && hidden !== null) {
      spans.push([hidden, mk.at]);
      hidden = null;
    } else if (mk.kind === "blur" && blur === null) blur = mk.at;
    else if (mk.kind === "focus" && blur !== null) {
      spans.push([blur, mk.at]);
      blur = null;
    }
  }
  if (hidden !== null) spans.push([hidden, m.durationMs]);
  if (blur !== null) spans.push([blur, m.durationMs]);
  spans.sort((a, b) => a[0] - b[0]);
  let covered = 0;
  let cur: [number, number] | null = null;
  for (const [s, e] of spans) {
    if (cur !== null && s <= cur[1]) cur[1] = Math.max(cur[1], e);
    else {
      if (cur !== null) covered += cur[1] - cur[0];
      cur = [s, e];
    }
  }
  if (cur !== null) covered += cur[1] - cur[0];
  return m.durationMs - covered;
}

function independentActions(m: Measurement): number {
  let n = 0;
  let pressed = false;
  let released = false;
  let afterKey = false;
  for (const mk of m.marks) {
    const kind = mk.kind;
    if (kind === "press" || kind === "key") {
      n++;
    } else if (
      kind === "activate" &&
      !pressed &&
      !released &&
      !(afterKey && mk.method === "keyboard")
    ) {
      n++;
    }
    if (kind === "press") {
      pressed = true;
    } else if (
      kind === "release" ||
      kind === "cancel" ||
      kind === "blur" ||
      kind === "hidden"
    ) {
      pressed = false;
    }
    released = kind === "release";
    afterKey = kind === "key";
  }
  return n;
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) deepFreeze(Reflect.get(value, key));
    Object.freeze(value);
  }
  return value;
}

export function buildEvidence(
  rawBoundary: unknown,
  payload: unknown
): FrozenEvidence | null {
  const boundary = parseBoundary(rawBoundary);
  if (boundary === null) return null;
  if (boundary.seq === 0) {
    if (payload !== null) return null;
    return deepFreeze({
      boundary,
      metrics: null,
      methods: [],
      keyIntervals: 0,
      activeMoveBuckets: 0,
      activeScrollBuckets: 0,
      visibleMs: 0,
      independentActions: 0,
      transitionCount: 0,
    });
  }
  if (boundary.loss !== null || !validMeasurement(payload)) return null;
  if (payload.operationId !== boundary.operationId) return null;
  const s = summarize(payload);
  return deepFreeze({
    boundary,
    metrics: s.metrics,
    methods: [...s.sequence.methods],
    keyIntervals: s.keys.intervals.length,
    activeMoveBuckets: payload.buckets.filter((b) => b.moves > 0).length,
    activeScrollBuckets: payload.buckets.filter((b) => b.scrolls > 0).length,
    visibleMs: visibleDuration(payload),
    independentActions: independentActions(payload),
    transitionCount: s.sequence.transitions.length,
  });
}
