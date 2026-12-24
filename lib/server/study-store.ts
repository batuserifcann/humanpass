import { summarizeOperation } from "@/lib/study/server-features";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  STUDY_SCHEMA_VERSION,
  STUDY_TASK_VERSION,
  STUDY_TASKS,
  type ServerObservation,
} from "@/lib/study/contracts";
import { digest } from "@/lib/study/operation";
import { hasKeys } from "@/lib/study/fields";
import { inspectVisit, validBatch, type Visit } from "@/research/pilot-integrity";
import { prepareDecisions, StudyError, transaction } from "./research-operations";
import { checkOrigin, cookieHash, id, readBody, reply } from "./research-http";
import { prepareMeasurements, enabled } from "./measurement-store";

const lifetime = 30 * 60_000;
export const secret = () => randomBytes(32).toString("base64url");
export function withStudy<T>(init: boolean, run: (db: DatabaseSync) => T) {
  const file = process.env.HUMANPASS_STUDY_DB;
  if (!file || (!init && !existsSync(file))) throw new StudyError(503, "STUDY_UNAVAILABLE");
  const fresh = !existsSync(file);
  const source = process.env.HUMANPASS_STUDY_PHASE ?? "rehearsal";
  // Archived protocol references cannot enable field collection. Keep the
  // mismatch diagnostic for an existing database without modifying it.
  if (init && source !== "rehearsal") {
    if (!fresh && process.env.HUMANPASS_PROTOCOL_RECORD) {
      const existing = new (process.getBuiltinModule("node:sqlite").DatabaseSync)(file, { readOnly: true });
      try {
        if (existing.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='study_source'").get()
          && existing.prepare("SELECT source FROM study_source").get()?.source !== source)
          throw new StudyError(409, "SOURCE_MISMATCH");
      } finally {
        existing.close();
      }
    }
    throw new StudyError(403, "FIELD_STUDY_CLOSED");
  }
  if (init) mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new (process.getBuiltinModule("node:sqlite").DatabaseSync)(file);
  try {
    if (fresh) chmodSync(file, 0o600);
    db.exec("PRAGMA busy_timeout=1500; PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON");
    if (init) {
      db.exec(`
        CREATE TABLE IF NOT EXISTS study_source (
          singleton INTEGER PRIMARY KEY CHECK(singleton=1), source TEXT NOT NULL
        ) STRICT;
        CREATE TABLE IF NOT EXISTS study_sessions (
          study_session_id TEXT PRIMARY KEY, session_hash TEXT UNIQUE NOT NULL,
          consent_active INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL,
          consent_at_ms INTEGER NOT NULL, consent_version INTEGER NOT NULL,
          visit_json TEXT NOT NULL, rejected INTEGER NOT NULL DEFAULT 0
        ) STRICT;
        CREATE TABLE IF NOT EXISTS study_operation_evidence_v1 (
          study_session_id TEXT REFERENCES study_sessions ON DELETE CASCADE,
          operation_id TEXT PRIMARY KEY, task_id TEXT NOT NULL,
          schema_version INTEGER NOT NULL, task_version INTEGER NOT NULL,
          evidence_json TEXT, UNIQUE(study_session_id,task_id)
        ) STRICT;`);
      // Legacy databases without provenance may be replayed but never promoted.
      db.prepare("INSERT OR IGNORE INTO study_source VALUES (1,?)").run("rehearsal");
      if (db.prepare("SELECT source FROM study_source").get()?.source !== source)
        throw new StudyError(409, "SOURCE_MISMATCH");
      prepareDecisions(db);
      prepareMeasurements(db);
    }
    return transaction(db, () => run(db));
  } finally {
    db.close();
  }
}

function start(db: DatabaseSync, request: Request) {
  const token = secret();
  const now = Date.now();
  const session = {
    schemaVersion: STUDY_SCHEMA_VERSION,
    taskVersion: STUDY_TASK_VERSION,
    studySessionId: randomUUID(),
    operations: [],
  };
  db.prepare("INSERT INTO study_sessions VALUES (?,?,1,?,?,1,?,0)").run(
    session.studySessionId,
    digest(token),
    now + lifetime,
    now,
    JSON.stringify({ session, observations: [], batches: [] })
  );
  const response = reply(enabled() ? { ...session, measurements: true } : session, 201);
  response.headers.set("Set-Cookie", cookie(request, token));
  return response;
}

function cookie(request: Request, value: string) {
  return (
    `hp_study=${value}; HttpOnly; SameSite=Strict; Path=/api/research; Max-Age=${value ? 1800 : 0}` +
    (new URL(request.url).protocol === "https:" ? "; Secure" : "")
  );
}

function record(db: DatabaseSync, hash: string, task: boolean, body: Record<string, unknown>) {
  const now = Date.now();
  const row = db
    .prepare("SELECT * FROM study_sessions WHERE session_hash=? AND consent_active=1 AND expires_at_ms>?")
    .get(hash, now);
  if (!row) throw new StudyError(403, "SESSION_CLOSED");
  const visit: Visit = JSON.parse(String(row.visit_json));
  const { session, batches, observations } = visit;
  const { studySessionId, operations } = session;
  const last = operations.at(-1);
  if (observations.length >= 512) throw new StudyError(429, "VISIT_LIMIT");
  const decided =
    last && db.prepare("SELECT 1 FROM study_decisions_v1 WHERE operation_id=?").get(last.operationId);
  const common = {
    schemaVersion: STUDY_SCHEMA_VERSION,
    studySessionId,
    serverSeq: observations.length + 1,
    receivedAtMs: now,
  };
  let outcome: ServerObservation["outcome"] = "accepted";
  let observation: ServerObservation;
  let next: Visit = visit;
  if (task) {
    if (!hasKeys(body, ["taskId"])) throw new StudyError(400, "INVALID_TASK");
    let op = last;
    if (last && last.taskId === body.taskId && !decided) outcome = "duplicate";
    else {
      const taskId = STUDY_TASKS[operations.length];
      if (!taskId || body.taskId !== taskId || (last && !decided)) throw new StudyError(409, "TASK_ORDER");
      op = { taskId, operationId: randomUUID() };
      db.prepare("INSERT INTO study_operation_evidence_v1 VALUES (?,?,?,?,?,NULL)").run(
        studySessionId,
        op.operationId,
        taskId,
        session.schemaVersion,
        session.taskVersion
      );
      next = { ...visit, session: { ...session, operations: [...operations, op] } };
    }
    observation = { ...common, operationId: op!.operationId, request: "task_start", outcome };
  } else {
    if (!last || decided) throw new StudyError(409, "TASK_CLOSED");
    const batch =
      validBatch(body) &&
      id(body.batchId) &&
      body.studySessionId === studySessionId &&
      body.operationId === last.operationId
        ? body
        : null;
    const prior = batch && batches.find((b) => b.batchId === batch.batchId);
    if (!batch || (prior && JSON.stringify(prior) !== JSON.stringify(batch))) outcome = "failed";
    else if (prior) outcome = "duplicate";
    else if (
      batches.some(
        (b) => b.operationId === last.operationId && b.events.some((e) => e.type === "task_complete")
      ) ||
      batch.events.some(
        (e, i) =>
          e.elapsedMs > now - Number(row.consent_at_ms) + 2000 ||
          (e.type === "task_complete" && i !== batch.events.length - 1)
      )
    )
      outcome = "failed";
    else next = { ...visit, batches: [...batches, batch] };
    observation = {
      ...common,
      operationId: last.operationId,
      request: "event_batch",
      batchId: batch?.batchId ?? randomUUID(),
      outcome,
    };
  }
  next = { ...next, observations: [...observations, observation] };
  if (!task && !inspectVisit(next).ordered) outcome = "failed";
  if (outcome === "failed") {
    // Keep only the receipt of a rejection. The rejected payload may contain personal data.
    next = {
      ...visit,
      observations: [
        ...observations,
        { ...observation, outcome, request: "event_batch", batchId: randomUUID() },
      ],
    };
  }
  if (enabled()) {
    const stored = db
      .prepare(
        "SELECT COUNT(*) AS packets, COALESCE(SUM(length(CAST(payload AS BLOB))), 0) AS bytes FROM study_measurements_v2 WHERE study_session_id=?"
      )
      .get(studySessionId);
    const batchBytes = next.batches.reduce((sum, b) => sum + Buffer.byteLength(JSON.stringify(b)), 0);
    if (
      next.observations.length + Number(stored?.packets ?? 0) > 512 ||
      batchBytes + Number(stored?.bytes ?? 0) > 1024 * 1024
    )
      throw new StudyError(429, "VISIT_LIMIT");
  }
  db.prepare("UPDATE study_sessions SET visit_json=?, rejected=rejected+? WHERE session_hash=?").run(
    JSON.stringify(next),
    Number(outcome === "failed"),
    hash
  );
  const { evidence } = summarizeOperation(next, observation.operationId, observation.serverSeq);
  db.prepare("UPDATE study_operation_evidence_v1 SET evidence_json=? WHERE operation_id=?").run(
    JSON.stringify(evidence),
    observation.operationId
  );
  if (outcome === "failed") return reply({ error: "INVALID_BATCH" }, 400);
  return reply({ outcome, operation: next.session.operations.at(-1) });
}

export async function handleStudy(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof StudyError) return reply({ error: error.message }, error.status);
    return reply({ error: "STUDY_UNAVAILABLE" }, 503);
  }
}

export function studyRequest(request: Request, path: "sessions" | "tasks" | "events" | "withdraw") {
  return handleStudy(async () => {
    checkOrigin(request);
    if (path === "sessions") {
      const benchmark = process.env.HUMANPASS_BENCH_ID;
      if ((request.headers.get("x-hp-benchmark") ?? "") !== (benchmark ?? ""))
        throw new StudyError(403, "WRONG_LAB");
      const url = new URL(request.url);
      const host = request.headers.get("host") ?? url.host;
      const local = ["localhost", "127.0.0.1", "[::1]"];
      if (!local.includes(url.hostname) ||
          !local.some((name) => host === name + (url.port ? ":" + url.port : "")))
        throw new StudyError(403, "LOCAL_LAB_ONLY");
      const body = await readBody(request);
      if (!hasKeys(body, ["consent", "version"]) || body.consent !== true || body.version !== 1)
        throw new StudyError(400, "CONSENT_REQUIRED");
      return withStudy(true, (db) => start(db, request));
    }
    const hash = cookieHash(request);
    if (path === "withdraw")
      return withStudy(false, (db) => {
        const expected = request.headers.get("x-study-visit");
        if (!id(expected)) throw new StudyError(400, "VISIT_REQUIRED");
        if (
          !db
            .prepare("DELETE FROM study_sessions WHERE session_hash=? AND study_session_id=?")
            .run(hash, expected).changes
        )
          throw new StudyError(403, "SESSION_CLOSED");
        const response = reply({ deleted: true });
        response.headers.set("Set-Cookie", cookie(request, ""));
        return response;
      });
    let body;
    try {
      body = await readBody(request, path === "events" ? 65536 : 2048);
    } catch (error) {
      // Include malformed and oversized submissions in QC without persisting the rejected body.
      if (path === "events" && error instanceof StudyError)
        withStudy(false, (db) =>
          db
            .prepare(
              "UPDATE study_sessions SET rejected=rejected+1 WHERE session_hash=? AND consent_active=1 AND expires_at_ms>?"
            )
            .run(hash, Date.now())
        );
      throw error;
    }
    return withStudy(false, (db) => record(db, hash, path === "tasks", body));
  });
}
