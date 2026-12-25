import { deepStrictEqual, ok, strictEqual } from "node:assert";
import type { DatabaseSync } from "node:sqlite";
import type { StudyAssessment } from "@/lib/study/contracts";
import { validMeasurement, type Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { history } from "@/lib/study/measurement-details";
import { summarizeOperation } from "@/lib/study/server-features";
import type { Visit } from "@/research/pilot-integrity";

export function auditMeasurements(db: DatabaseSync, session: string) {
  const visit: Visit = JSON.parse(
    String(
      db
        .prepare("SELECT visit_json FROM study_sessions WHERE study_session_id=? AND consent_active=1")
        .get(session)?.visit_json
    )
  );
  const rows = db
    .prepare(
      "SELECT d.*, c.seq AS cutoff, m.seq AS n, m.received_at_ms, m.payload, m.summary FROM study_decisions_v1 d LEFT JOIN study_measurement_cutoffs_v2 c USING(assessment_id) LEFT JOIN study_measurements_v2 m USING(study_session_id,operation_id) WHERE d.study_session_id=? ORDER BY d.rowid"
    )
    .all(session);
  const count = Number(
    db.prepare("SELECT COUNT(*) AS n FROM study_measurements_v2 WHERE study_session_id=?").get(session)?.n
  );
  ok(rows.length > 0, "no measurements");
  strictEqual(rows.length, count, "measurement count mismatch");
  const previous: Measurement[] = [];
  return rows.map((row, i) => {
    strictEqual(row.cutoff, row.n, "cutoff mismatch");
    strictEqual(row.n, i + 1, "sequence mismatch");
    const dec: StudyAssessment = JSON.parse(String(row.decision_json));
    const body: unknown = JSON.parse(String(row.payload));
    strictEqual(dec.studySessionId, session);
    strictEqual(dec.operationId, row.operation_id);
    strictEqual(dec.assessmentId, row.assessment_id);
    if (Number(row.received_at_ms) > dec.assessedAtMs) throw new Error("receipt after assessment");
    if (!validMeasurement(body)) throw new Error("invalid measurement");
    if (body.operationId !== row.operation_id) throw new Error("operation mismatch");
    const summary = summarize(body);
    deepStrictEqual(summary, JSON.parse(String(row.summary)), "summary mismatch");
    strictEqual(
      summarizeOperation(visit, body.operationId, dec.evidenceWindow.serverSeq!.last).browser.durationMs,
      body.durationMs,
      "duration mismatch"
    );
    const verified = {
      task: String(row.task_id),
      summary,
      bytes: Buffer.byteLength(String(row.payload)),
      history: history(previous, body),
    };
    previous.push(body);
    return verified;
  });
}
