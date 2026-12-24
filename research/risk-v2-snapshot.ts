import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { readFrozenEvidence } from "@/lib/server/risk-v2-evidence";
import { chooseKind, type ChallengeKind } from "@/lib/risk/v2/challenges";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { shadowVisit } from "@/research/risk-v2-shadow";

type BaseItem = ReturnType<typeof shadowVisit>[number];
export type SnapshotItem = BaseItem & {
  matched: boolean;
  method: ChallengeKind | null;
  error: string | null;
};

type DecisionRef = { operationId: string | null; assessmentId: string | null };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isList(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function toRef(value: unknown): DecisionRef {
  const row = isRecord(value) ? value : {};
  return {
    operationId: typeof row.operation_id === "string" && row.operation_id ? row.operation_id : null,
    assessmentId: typeof row.assessment_id === "string" && row.assessment_id ? row.assessment_id : null,
  };
}

function hasTable(db: DatabaseSync, name: string): boolean {
  return isRecord(
    db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = ?").get(name),
  );
}

export function snapshotVisit(
  db: DatabaseSync,
  sessionId: string,
  source: string,
  capture = false,
): SnapshotItem[] {
  const base = shadowVisit(db, sessionId);
  const active = isRecord(
    db.prepare(
      "SELECT 1 AS present FROM study_sessions WHERE study_session_id = ? AND consent_active = 1",
    ).get(sessionId),
  );
  if (!active) return [];
  if (capture && !db.isTransaction) {
    throw new Error("study_shadow_v2 capture requires an active transaction");
  }

  const rawRows: unknown = db.prepare(
    "SELECT task_id, operation_id, assessment_id, decision_json FROM study_decisions_v1 WHERE study_session_id = ? ORDER BY rowid",
  ).all(sessionId);
  const refs = (isList(rawRows) ? rawRows : []).map(toRef);

  if (capture) {
    db.exec(
      `CREATE TABLE IF NOT EXISTS study_shadow_v2 (
         assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
         snapshot_json TEXT NOT NULL
       ) STRICT`,
    );
  }
  const tableReady = capture || hasTable(db, "study_shadow_v2");
  const insertStmt = capture
    ? db.prepare(
        "INSERT INTO study_shadow_v2 (assessment_id, snapshot_json) VALUES (?, ?) ON CONFLICT(assessment_id) DO NOTHING",
      )
    : null;
  const selectStmt = tableReady
    ? db.prepare("SELECT snapshot_json FROM study_shadow_v2 WHERE assessment_id = ?")
    : null;

  const out: SnapshotItem[] = [];
  let expectedIndex = 0;
  let priorIncomplete = false;
  let lastSeq = 0;

  for (const [index, item] of base.entries()) {
    const ref = refs[index] ?? { operationId: null, assessmentId: null };
    let orderBad = item.taskId === null;
    if (item.taskId !== null) {
      const taskIndex = STUDY_TASKS.indexOf(item.taskId);
      if (taskIndex !== expectedIndex) orderBad = true;
      expectedIndex = taskIndex + 1;
    }

    const evidence =
      item.status === "ok" && item.taskId !== null && ref.operationId !== null && ref.assessmentId !== null
        ? readFrozenEvidence(db, sessionId, ref.operationId, ref.assessmentId)
        : null;
    const evidenceBad = item.status === "ok" && evidence === null;
    let seqBad = false;
    if (evidence !== null) {
      const seq = evidence.boundary.seq;
      seqBad = seq <= lastSeq;
      if (!seqBad) lastSeq = seq;
    }

    const historyIncomplete = item.historyIncomplete || priorIncomplete || orderBad || seqBad;
    const adjusted: BaseItem = { ...item, historyIncomplete };
    priorIncomplete = priorIncomplete || orderBad || seqBad || evidenceBad || item.status !== "ok";

    const method =
      adjusted.v2 !== null &&
      adjusted.v2.recommendation === "verify" &&
      adjusted.taskId !== null
        ? chooseKind({
            taskId: adjusted.taskId,
            band: adjusted.v2.band ?? null,
            method: evidence?.methods[0] ?? "unknown",
            product: null,
          })
        : null;
    const candidate = { source, evidence, item: adjusted, method };

    if (
      capture &&
      insertStmt !== null &&
      ref.assessmentId !== null &&
      !historyIncomplete &&
      evidence !== null
    ) {
      insertStmt.run(ref.assessmentId, JSON.stringify(candidate));
    }

    const storedRow: unknown =
      selectStmt !== null && ref.assessmentId !== null ? selectStmt.get(ref.assessmentId) : undefined;
    if (!isRecord(storedRow) || typeof storedRow.snapshot_json !== "string") {
      out.push({ ...adjusted, matched: false, method, error: "missing_snapshot" });
      continue;
    }
    const parsed = parseJson(storedRow.snapshot_json);
    if (parsed === null) {
      out.push({ ...adjusted, matched: false, method, error: "invalid_snapshot" });
      continue;
    }
    if (isDeepStrictEqual(parsed, parseJson(JSON.stringify(candidate)))) {
      out.push({ ...adjusted, matched: true, method, error: null });
      continue;
    }
    const error =
      isRecord(parsed) && parsed.source !== source
        ? "source_mismatch"
        : evidence === null || adjusted.status !== "ok"
          ? "invalid_evidence"
          : historyIncomplete
            ? "history_uncertain"
            : "snapshot_mismatch";
    out.push({ ...adjusted, matched: false, method, error });
  }
  return out;
}
