import type { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { validMeasurement, type Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { STUDY_TASKS } from "@/lib/study/contracts";
import type { Visit } from "@/research/pilot-integrity";
import { enabled } from "@/lib/server/measurement-store";
import { handleStudy, withStudy } from "@/lib/server/study-store";
import { checkOrigin, cookieHash, readBody, reply } from "@/lib/server/research-http";
import { activeOperation, findDecision, StudyError } from "@/lib/server/research-operations";

const MAX_BYTES = 1_048_576;

function localOnly(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const names = ["localhost", "127.0.0.1", "[::1]"];
  if (!names.includes(url.hostname) || !names.some((n) => host === n + (url.port ? ":" + url.port : "")))
    throw new StudyError(403, "LOCAL_LAB_ONLY");
}

function ingest(db: DatabaseSync, hash: string, m: Measurement) {
  const session = db
    .prepare(
      "SELECT study_session_id, visit_json FROM study_sessions WHERE session_hash=? AND consent_active=1 AND expires_at_ms>?"
    )
    .get(hash, Date.now());
  if (!session) throw new StudyError(403, "SESSION_CLOSED");
  const sessionId = String(session.study_session_id);
  const visit: Visit = JSON.parse(String(session.visit_json));
  const op = visit.session.operations.at(-1);
  if (!op || op.operationId !== m.operationId || findDecision(db, sessionId, op.operationId))
    throw new StudyError(409, "TASK_CLOSED");
  activeOperation(db, hash, m.operationId, Date.now());

  const payload = JSON.stringify(m);
  const prior = db
    .prepare("SELECT study_session_id, payload FROM study_measurements_v2 WHERE operation_id=?")
    .get(m.operationId);
  if (prior) {
    if (
      String(prior.study_session_id) !== sessionId ||
      !isDeepStrictEqual(JSON.parse(String(prior.payload)), m)
    )
      throw new StudyError(409, "MEASUREMENT_MISMATCH");
    return reply({ outcome: "duplicate" });
  }
  const completed = visit.batches.some(
    (b) =>
      b.operationId === op.operationId &&
      b.events.some((e) => e.type === "task_complete" && e.durationMs === m.durationMs)
  );
  if (!completed) throw new StudyError(409, "TASK_NOT_COMPLETE");

  const existing = db
    .prepare("SELECT payload FROM study_measurements_v2 WHERE study_session_id=?")
    .all(sessionId);
  const batchBytes = visit.batches.reduce((sum, b) => sum + Buffer.byteLength(JSON.stringify(b)), 0);
  const bytes = existing.reduce(
    (sum, r) => sum + Buffer.byteLength(String(r.payload)),
    batchBytes + Buffer.byteLength(payload)
  );
  const remaining = STUDY_TASKS.length - visit.session.operations.length;
  if (
    visit.observations.length + existing.length + remaining * 4 >= 512 ||
    bytes + remaining * 2 * 65_536 > MAX_BYTES
  )
    throw new StudyError(429, "VISIT_LIMIT");

  const seq = existing.length + 1;
  const summary = summarize(m);
  db.prepare("INSERT INTO study_measurements_v2 VALUES (?,?,?,?,?,?)").run(
    sessionId,
    m.operationId,
    seq,
    Date.now(),
    payload,
    JSON.stringify(summary)
  );
  return reply({ outcome: "accepted" });
}

export async function measurementRequest(request: Request) {
  return handleStudy(async () => {
    checkOrigin(request);
    if (!enabled()) throw new StudyError(403, "MEASUREMENTS_DISABLED");
    localOnly(request);
    const hash = cookieHash(request);
    const body = await readBody(request, 65536);
    if (!validMeasurement(body)) throw new StudyError(400, "INVALID_MEASUREMENT");
    return withStudy(false, (db) => ingest(db, hash, body));
  });
}
