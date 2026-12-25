import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";

export type PastTask = {
  studySessionId: string;
  operationId: string;
  taskId: StudyTaskId;
  completedAtMs: number;
  order: number;
  outcome: "passed" | "none" | "cancelled" | "expired" | "technical" | "failed";
  wrongAttempts: number;
  observed: boolean;
};

type CurrentTask = {
  studySessionId: string;
  operationId: string;
  taskId: StudyTaskId;
  assessedAtMs: number;
  order: number;
};

const SCALE = 10_000;
const FIRST_TRY_NEGATIVE = 200;
const WRONG_PASS_POSITIVE = 150;
const OBSERVED_POSITIVE = 100;
const MAX_OBSERVED_POSITIVE = 200;

function zeroEffect(): { count: number; delta: number; positive: number; negative: number } {
  return { count: 0, delta: 0, positive: 0, negative: 0 };
}

function nonnegSafe(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

function catalogIndex(taskId: StudyTaskId): number {
  return STUDY_TASKS.indexOf(taskId);
}

function sameRecord(a: PastTask, b: PastTask): boolean {
  return (
    a.taskId === b.taskId
    && a.completedAtMs === b.completedAtMs
    && a.order === b.order
    && a.outcome === b.outcome
    && a.wrongAttempts === b.wrongAttempts
    && a.observed === b.observed
  );
}

function eligible(r: PastTask, current: CurrentTask, currentIndex: number): boolean {
  if (r.outcome !== "passed" && r.outcome !== "none") return false;
  if (!nonnegSafe(r.completedAtMs) || r.completedAtMs > current.assessedAtMs) return false;
  if (!nonnegSafe(r.order) || r.order >= current.order) return false;
  if (!nonnegSafe(r.wrongAttempts) || typeof r.observed !== "boolean") return false;
  const index = catalogIndex(r.taskId);
  return currentIndex >= 0 && index >= 0 && index < currentIndex;
}

export function historyEffect(
  current: {
    studySessionId: string;
    operationId: string;
    taskId: StudyTaskId;
    assessedAtMs: number;
    order: number;
  },
  records: readonly PastTask[],
  cap: number,
): { count: number; delta: number; positive: number; negative: number } {
  if (
    typeof current.studySessionId !== "string"
    || current.studySessionId === ""
    || typeof current.operationId !== "string"
    || current.operationId === ""
    || !nonnegSafe(current.assessedAtMs)
    || !nonnegSafe(current.order)
    || !Array.isArray(records)
  ) {
    return zeroEffect();
  }

  const limit = Number.isFinite(cap) ? Math.min(0.1, Math.max(0, cap)) : 0;
  const currentIndex = catalogIndex(current.taskId);
  const groups = new Map<string, PastTask | null>();

  for (const r of records) {
    if (
      r === null
      || typeof r !== "object"
      || typeof r.operationId !== "string"
      || r.operationId === ""
      || r.studySessionId !== current.studySessionId
      || r.operationId === current.operationId
      || !nonnegSafe(r.completedAtMs)
      || r.completedAtMs > current.assessedAtMs
      || !nonnegSafe(r.order)
      || r.order >= current.order
    ) {
      continue;
    }
    const prev = groups.get(r.operationId);
    if (prev === undefined) groups.set(r.operationId, r);
    else if (prev !== null && !sameRecord(prev, r)) groups.set(r.operationId, null);
  }

  const valid: PastTask[] = [];
  const taskCounts = new Map<StudyTaskId, number>();
  for (const r of groups.values()) {
    if (r === null || !eligible(r, current, currentIndex)) continue;
    valid.push(r);
    taskCounts.set(r.taskId, (taskCounts.get(r.taskId) ?? 0) + 1);
  }

  let count = 0;
  let positiveUnits = 0;
  let negativeUnits = 0;
  let observedUnits = 0;

  for (const r of valid) {
    if (taskCounts.get(r.taskId) !== 1) continue;
    count += 1;
    if (r.outcome === "passed") {
      if (r.wrongAttempts === 0) negativeUnits += FIRST_TRY_NEGATIVE;
      else positiveUnits += WRONG_PASS_POSITIVE;
    }
    if (r.observed) observedUnits += OBSERVED_POSITIVE;
  }

  positiveUnits += Math.min(observedUnits, MAX_OBSERVED_POSITIVE);
  const maxUnits = Math.floor(limit * SCALE + 1e-9);
  const grossUnits = positiveUnits + negativeUnits;
  let cappedPositive = positiveUnits;
  let cappedNegative = negativeUnits;

  if (grossUnits > maxUnits && grossUnits > 0) {
    cappedPositive = Math.min(Math.floor((positiveUnits * maxUnits) / grossUnits), maxUnits);
    cappedNegative = Math.min(
      Math.floor((negativeUnits * maxUnits) / grossUnits),
      maxUnits - cappedPositive,
    );
  }

  const positive = cappedPositive / SCALE;
  const negative = cappedNegative / SCALE;
  return { count, delta: positive - negative, positive, negative };
}

export function applyHistory(
  score: number | null,
  delta: number,
  lowBelow: number,
  highAt: number,
): number | null {
  if (score === null || !Number.isFinite(score)) return null;
  const base = Math.min(1, Math.max(0, score));
  const step = Number.isFinite(delta) ? delta : 0;
  const next = Math.min(1, Math.max(0, base + step));
  if (Number.isFinite(highAt) && score >= highAt) return Math.min(1, Math.max(highAt, next));
  if (Number.isFinite(lowBelow) && score >= lowBelow) return Math.min(1, Math.max(lowBelow, next));
  return next;
}
