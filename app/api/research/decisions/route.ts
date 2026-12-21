import { checkOrigin, cookieHash, reply } from "@/lib/server/research-http";
import { handleStudy, withStudy } from "@/lib/server/study-store";
import { StudyError } from "@/lib/server/research-operations";
import { digest } from "@/lib/study/operation";
import type { RiskAssessment } from "@/lib/risk/types";

export const runtime = "nodejs";
export function GET(request: Request) {
  return handleStudy(async () => {
    checkOrigin(request);
    if (process.env.HUMANPASS_REVIEW !== "local" || process.env.HUMANPASS_BLIND === "1")
      throw new StudyError(403, "REVIEW_CLOSED");
    const hash = cookieHash(request);
    const params = new URL(request.url).searchParams;
    const state = params.get("state") ?? "";
    const page = params.get("page") ?? "1";
    if (
      ![...params.keys()].every((k) => ["state", "page"].includes(k) && params.getAll(k).length === 1) ||
      !["", "low_risk", "needs_verification", "insufficient_evidence"].includes(state) ||
      !/^[1-9]\d{0,3}$/.test(page)
    )
      throw new StudyError(400, "INVALID_FILTER");
    return withStudy(false, (db) => {
      // Main visits are unpartitioned at collection time. Never expose a future holdout.
      const source = db.prepare("SELECT source FROM study_source").get()?.source;
      if (source !== "rehearsal" && source !== "pilot") throw new StudyError(403, "REVIEW_CLOSED");
      const session = db
        .prepare(
          "SELECT study_session_id FROM study_sessions WHERE session_hash=? AND consent_active=1 AND expires_at_ms>?"
        )
        .get(hash, Date.now());
      const expected = request.headers.get("x-study-visit");
      if (!session || (expected !== null && expected !== session.study_session_id))
        throw new StudyError(403, "SESSION_CLOSED");
      const rows = db
        .prepare(
          `SELECT d.*,v.committed_at_ms FROM study_decisions_v1 d
        LEFT JOIN study_vote_commits_v1 v USING(assessment_id) WHERE d.study_session_id=? ORDER BY d.rowid DESC`
        )
        .all(session.study_session_id);
      const decisions = rows
        .map((row) => {
          const json = String(row.decision_json);
          const assessment: RiskAssessment = JSON.parse(json);
          if (
            digest(json) !== row.decision_hash ||
            assessment.assessmentId !== row.assessment_id ||
            assessment.operationId !== row.operation_id ||
            assessment.studySessionId !== session.study_session_id
          )
            throw new StudyError(503, "INVALID_DECISION");
          return { assessment, taskId: row.task_id, committedAtMs: row.committed_at_ms };
        })
        .filter((r) => !state || r.assessment.state === state);
      const offset = (Number(page) - 1) * 3;
      return reply({
        studySessionId: session.study_session_id,
        total: decisions.length,
        items: decisions.slice(offset, offset + 3),
      });
    });
  });
}
