import { DatabaseSync } from "node:sqlite";
import { mkdirSync, writeFileSync } from "node:fs";
import { digest } from "@/lib/study/operation";
import { FEATURE_NAMES, FEATURE_VERSION } from "@/lib/risk/types";
import { inspectVisit, type Visit } from "./pilot-integrity";
import { summarizeOperation } from "@/lib/study/server-features";

export function snapshot(db: DatabaseSync) {
  db.exec("BEGIN");
  try {
    const source = db.prepare("SELECT source FROM study_source").get()?.source;
    if (!source) throw new Error("MISSING_SOURCE");
    const sessions = db
      .prepare(
        "SELECT study_session_id,visit_json,rejected FROM study_sessions WHERE consent_active=1 ORDER BY study_session_id"
      )
      .all();
    const challenges = db
      .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_challenges'")
      .get();
    const records = sessions.map((row) => {
      const visit: Visit = JSON.parse(String(row.visit_json));
      if (visit.session.studySessionId !== row.study_session_id) throw new Error("SESSION_MISMATCH");
      const quality = inspectVisit(visit);
      const tasks = visit.session.operations.map((op) => {
        const result = db
          .prepare(
            `SELECT o.evidence_json,d.decision_json,d.assessment_id,d.decision_hash
          FROM study_operation_evidence_v1 o LEFT JOIN study_decisions_v1 d USING(study_session_id,operation_id)
          WHERE o.study_session_id=? AND o.operation_id=?`
          )
          .get(row.study_session_id, op.operationId);
        if (!result?.decision_json) return null;
        if (digest(String(result.decision_json)) !== result.decision_hash)
          throw new Error("INVALID_DECISION");
        const decision = JSON.parse(String(result.decision_json));
        const summary = summarizeOperation(
          visit,
          op.operationId,
          decision.evidenceWindow.serverSeq?.last ?? 0
        );
        if (JSON.stringify(summary.evidence) !== result.evidence_json) throw new Error("EVIDENCE_MISMATCH");
        const burden = challenges
          ? db
              .prepare(
                "SELECT attempts,outcome,finished-started AS durationMs FROM study_challenges WHERE assessment_id=?"
              )
              .get(result.assessment_id)
          : null;
        const window = summary.evidence.evidenceWindow;
        const eligible =
          summary.evidence.integrity === "ok" &&
          !!window.browserSeq &&
          window.browserSeq.last > window.browserSeq.first &&
          summary.browser.durationMs !== null &&
          summary.server.requestCount !== null &&
          summary.server.requestCount -
            (summary.server.duplicateCount ?? 0) -
            (summary.server.failedCount ?? 0) >=
            2;
        return {
          taskId: op.taskId,
          eligible,
          features: summary.evidence.features,
          browser: summary.browser,
          server: summary.server,
          burden: burden ?? null,
        };
      });
      return { session: row.study_session_id, quality, rejected: row.rejected, tasks };
    });
    return {
      source,
      schemaVersion: 1,
      featureVersion: FEATURE_VERSION,
      featureNames: FEATURE_NAMES,
      records,
    };
  } finally {
    db.exec("ROLLBACK");
  }
}

if (require.main === module) {
  const file = process.env.HUMANPASS_STUDY_DB;
  if (!file) throw new Error("HUMANPASS_STUDY_DB required");
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const data = JSON.stringify(snapshot(db));
    mkdirSync("data/private", { mode: 0o700, recursive: true });
    const out = "data/private/" + digest(data) + ".json";
    writeFileSync(out, data, { mode: 0o600, flag: "wx" });
    console.log(out);
  } finally {
    db.close();
  }
}
