import { randomInt } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { chooseKind, makeChallenge, type Challenge, type ChallengeContext, type ChallengeKind } from "@/lib/risk/v2/challenges";
import { bindingHash, digest, type OperationBinding } from "@/lib/study/operation";
import { StudyError } from "@/lib/server/research-operations";
import { finishProgress, startProgress } from "@/lib/server/risk-v2-progress";

type Question = Challenge["question"];
const MAX_FAILURES = 3;
const CHALLENGE_TTL_MS = 60_000;
const VERSION = "lab-v2-1";
const KINDS: readonly ChallengeKind[] = ["context", "order", "logic", "interaction", "accessible", "math"];

export type V2ChallengeView = { question: Question; deadlineAtMs: number; attemptsRemaining: number; alternative: boolean };
export type V2AnswerResult =
  | { status: "passed"; grant: string }
  | { status: "wrong"; attemptsRemaining: number }
  | { status: "failed" };

export function prepareV2Challenges(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_challenges_v2 (
      assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
      binding_hash TEXT NOT NULL, question_json TEXT NOT NULL, answer_digest TEXT NOT NULL,
      deadline_at_ms INTEGER NOT NULL, failures INTEGER NOT NULL DEFAULT 0 CHECK (failures BETWEEN 0 AND 3),
      alternative INTEGER NOT NULL DEFAULT 0 CHECK (alternative IN (0, 1)),
      state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'passed', 'failed', 'cancelled')),
      kind TEXT NOT NULL, version TEXT NOT NULL DEFAULT 'lab-v2-1',
      context_digest TEXT NOT NULL, started_at_ms INTEGER NOT NULL
    ) STRICT;
  `);
}

function isStrings(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  const list: unknown[] = value;
  return list.every((item) => typeof item === "string");
}

function readQuestion(value: unknown): Question {
  const q: unknown = typeof value === "string" ? JSON.parse(value) : null;
  if (typeof q !== "object" || q === null || !("kind" in q) || !("prompt" in q) || !("options" in q) ||
      !("count" in q) || typeof q.prompt !== "string" || typeof q.count !== "number" || !isStrings(q.options)) {
    throw new StudyError(500, "INVALID_CHALLENGE");
  }
  const kind = KINDS.find((item) => item === q.kind);
  if (!kind) throw new StudyError(500, "INVALID_CHALLENGE");
  return { kind, prompt: q.prompt, options: q.options, count: q.count };
}

function draw(ctx: ChallengeContext, kind?: ChallengeKind) {
  const made = makeChallenge(ctx, kind ?? chooseKind(ctx), (upper) => randomInt(upper));
  if (!made) throw new StudyError(400, "INVALID_CONTEXT");
  return made;
}

function contextDigest(ctx: ChallengeContext): string {
  return digest(JSON.stringify({ taskId: ctx.taskId, band: ctx.band, method: ctx.method, product: ctx.product }));
}

function view(question: Question, deadline: number, failures: number, used: number): V2ChallengeView {
  return { question, deadlineAtMs: deadline, attemptsRemaining: MAX_FAILURES - failures, alternative: used === 1 };
}

function ensurePending(db: DatabaseSync, op: OperationBinding, now: number): void {
  if (!db.isTransaction) throw new StudyError(503, "TRANSACTION_REQUIRED");
  const row = db.prepare("SELECT binding_hash, recommendation, state FROM study_progress_v2 WHERE assessment_id = ?").get(op.assessmentId);
  if (!row || row.binding_hash !== bindingHash(op) || row.recommendation !== "verify") {
    throw new StudyError(409, "PROGRESS_REQUIRED");
  }
  startProgress(db, op, "verify", now);
  if (row.state !== "pending") throw new StudyError(409, "INVALID_PROGRESS_STATE");
}

function challengeRow(db: DatabaseSync, op: OperationBinding) {
  const row = db.prepare("SELECT * FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId);
  if (!row || row.binding_hash !== bindingHash(op)) throw new StudyError(409, "CHALLENGE_MISMATCH");
  return row;
}

function validResponse(value: unknown, max: number): value is string[] {
  return isStrings(value) && value.length > 0 && value.length <= max &&
    new Set(value).size === value.length && value.every((item) => item.trim().length > 0);
}

export function openV2Challenge(db: DatabaseSync, op: OperationBinding, ctx: ChallengeContext,
  now: number, alternative = false, comparator?: "math"): V2ChallengeView {
  if (ctx.taskId !== op.taskId) throw new StudyError(409, "CONTEXT_MISMATCH");
  startProgress(db, op, "verify", now);
  const p = db.prepare("SELECT state FROM study_progress_v2 WHERE assessment_id = ?").get(op.assessmentId);
  if (p?.state !== "pending") throw new StudyError(409, "INVALID_PROGRESS_STATE");
  const ctxDigest = contextDigest(ctx);
  const existing = db.prepare("SELECT * FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId);
  if (existing) {
    if (existing.binding_hash !== bindingHash(op)) throw new StudyError(409, "OPERATION_MISMATCH");
    if (existing.context_digest !== ctxDigest) throw new StudyError(409, "CONTEXT_MISMATCH");
    const deadline = Number(existing.deadline_at_ms);
    if (now >= deadline) throw new StudyError(410, "CHALLENGE_EXPIRED");
    let json = existing.question_json;
    let used = Number(existing.alternative);
    if (alternative && used === 0) {
      const next = draw(ctx, "accessible");
      json = JSON.stringify(next.question);
      used = 1;
      db.prepare("UPDATE study_challenges_v2 SET question_json = ?, answer_digest = ?, alternative = 1 WHERE assessment_id = ?")
        .run(json, digest(JSON.stringify(next.answer)), op.assessmentId);
    }
    return view(readQuestion(json), deadline, Number(existing.failures), used);
  }
  const made = draw(ctx, alternative ? "accessible" : comparator === "math" ? "math" : undefined);
  const deadline = Math.min(op.expiresAtMs, now + CHALLENGE_TTL_MS);
  db.prepare(`INSERT INTO study_challenges_v2
    (assessment_id, binding_hash, question_json, answer_digest, deadline_at_ms, alternative, kind, version, context_digest, started_at_ms)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(op.assessmentId, bindingHash(op), JSON.stringify(made.question),
      digest(JSON.stringify(made.answer)), deadline, alternative ? 1 : 0, made.question.kind, VERSION, ctxDigest, now);
  return view(made.question, deadline, 0, alternative ? 1 : 0);
}

export function answerV2Challenge(db: DatabaseSync, op: OperationBinding, received: unknown, now: number): V2AnswerResult {
  ensurePending(db, op, now);
  const row = challengeRow(db, op);
  const question = readQuestion(row.question_json);
  if (now >= Number(row.deadline_at_ms)) throw new StudyError(410, "CHALLENGE_EXPIRED");
  if (!validResponse(received, question.options.length)) throw new StudyError(400, "INVALID_RESPONSE");
  if (digest(JSON.stringify(received)) === row.answer_digest) {
    const grant = finishProgress(db, op, "passed", now);
    if (!grant) throw new StudyError(500, "GRANT_REQUIRED");
    db.prepare("UPDATE study_challenges_v2 SET state = 'passed' WHERE assessment_id = ?").run(op.assessmentId);
    return { status: "passed", grant };
  }
  const failures = Number(row.failures) + 1;
  if (failures >= MAX_FAILURES) {
    finishProgress(db, op, "failed", now);
    db.prepare("UPDATE study_challenges_v2 SET failures = ?, state = 'failed' WHERE assessment_id = ?").run(failures, op.assessmentId);
    return { status: "failed" };
  }
  db.prepare("UPDATE study_challenges_v2 SET failures = ? WHERE assessment_id = ?").run(failures, op.assessmentId);
  return { status: "wrong", attemptsRemaining: MAX_FAILURES - failures };
}

export function cancelV2Challenge(db: DatabaseSync, op: OperationBinding, now: number): void {
  ensurePending(db, op, now);
  challengeRow(db, op);
  finishProgress(db, op, "cancelled", now);
  db.prepare("UPDATE study_challenges_v2 SET state = 'cancelled' WHERE assessment_id = ?").run(op.assessmentId);
}
