import { hasKeys, isObject } from "@/lib/study/fields";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { inspectVisit, summarizeSlice, type Visit } from "./pilot-integrity";

function invalid(): never { throw new Error("INVALID_VISIT_MANIFEST"); }
function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function visit(value: unknown): Visit {
  if (!hasKeys(value, ["session", "batches", "observations"]) || !isObject(value.session)
    || !nonempty(value.session.studySessionId) || !Array.isArray(value.session.operations)
    || !value.session.operations.every(isObject) || !Array.isArray(value.batches)
    || !Array.isArray(value.observations)) invalid();
  // Keep malformed events and receipts in the denominator. inspectVisit checks individual fields.
  return value as Visit;
}

const rate = (count: number, total: number) => total ? count / total : null;

export function pilotReport(input: unknown) {
  if (!Array.isArray(input)) invalid();
  const counts = summarizeSlice(input.map(visit));
  return {
    ...counts,
    batchValidity: rate(counts.validBatches, counts.batches),
    visitOrder: rate(counts.orderedVisits, counts.visits),
    completion: rate(counts.completedTasks, counts.expectedTasks),
  };
}

// P08A only. Link pseudonyms in memory after the integrity check, never in a feature vector.
export function humanSlice(input: unknown, manifest: unknown) {
  if (!Array.isArray(input) || !Array.isArray(manifest) || input.length !== manifest.length) invalid();
  const visits = input.map(visit);
  const counts = summarizeSlice(visits);
  const remaining = new Map(visits.map(v => [v.session.studySessionId, v]));
  const days = new Map<string, Set<number>>();
  for (const row of manifest) {
    if (!hasKeys(row, ["studySessionId", "participantCode", "visitDay", "consentActive", "evidenceRef"])
      || !nonempty(row.studySessionId) || !nonempty(row.participantCode) || !nonempty(row.evidenceRef)
      || row.consentActive !== true || (row.visitDay !== 1 && row.visitDay !== 2)) invalid();
    const current = remaining.get(row.studySessionId);
    if (!current) invalid();
    remaining.delete(row.studySessionId);
    const completed = days.get(row.participantCode) ?? new Set<number>();
    const result = inspectVisit(current);
    if (result.ordered && result.completedTasks === STUDY_TASKS.length) completed.add(row.visitDay);
    days.set(row.participantCode, completed);
  }
  const completeDays = [...days.values()].reduce((n, set) => n + set.size, 0);
  return {
    ...counts, participants: days.size,
    twoCompleteDays: [...days.values()].filter(set => set.size === 2).length,
    distinctCompleteDays: completeDays, tasksOnCompleteDays: completeDays * STUDY_TASKS.length,
  };
}
