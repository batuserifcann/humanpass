import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import type { StudyTaskId } from "@/lib/study/contracts";
import type { ChallengeContext } from "@/lib/risk/v2/challenges";
import { bindingHash, digest, payloadHash, type OperationBinding, type VoteOption } from "@/lib/study/operation";
import { prepareDecisions, transaction } from "@/lib/server/research-operations";
import { completeProgress, nonVotePayloadHash, prepareProgress, startProgress } from "@/lib/server/risk-v2-progress";
import {
  answerV2Challenge, cancelV2Challenge, openV2Challenge, prepareV2Challenges,
} from "@/lib/server/risk-v2-challenge";

const NOW = 1_000;
let seq = 0;
const dbs: DatabaseSync[] = [];
afterEach(() => { for (const db of dbs.splice(0)) db.close(); });
const CTX: ChallengeContext = { taskId: "catalog_search", band: "medium", method: "pen", product: null };
function setup() {
  const db = new DatabaseSync(":memory:"); dbs.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("CREATE TABLE study_sessions (study_session_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires_at_ms INTEGER NOT NULL, consent_active INTEGER NOT NULL) STRICT");
  prepareDecisions(db); prepareProgress(db); prepareV2Challenges(db);
  db.prepare("INSERT INTO study_sessions VALUES ('s1', 's1-hash', ?, 1)").run(NOW + 600_000);
  return db;
}
function seed(db: DatabaseSync, task: StudyTaskId = "catalog_search", option?: VoteOption, expires = NOW + 120_000): OperationBinding {
  const op: OperationBinding = { studySessionId: "s1", operationId: `op-${++seq}`, assessmentId: `as-${seq}`, taskId: task,
    payloadHash: task === "sample_vote" ? payloadHash(option) : nonVotePayloadHash(task), expiresAtMs: expires };
  const json = JSON.stringify({ state: "low_risk", automationScore: 0.1 });
  db.prepare("INSERT INTO study_decisions_v1 (study_session_id, operation_id, assessment_id, task_id, " +
    "payload_hash, binding_hash, expires_at_ms, decision_json, decision_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(op.studySessionId, op.operationId, op.assessmentId, op.taskId, op.payloadHash, bindingHash(op), op.expiresAtMs, json, digest(json));
  return op;
}
function run<T extends object>(db: DatabaseSync, work: () => T): T {
  let out: T | undefined;
  transaction(db, () => { out = work(); });
  if (!out) throw new Error("expected transaction result");
  return out;
}
const open = (db: DatabaseSync, op: OperationBinding, alternative = false, now = NOW) =>
  run(db, () => openV2Challenge(db, op, { ...CTX, taskId: op.taskId }, now, alternative));
const answer = (db: DatabaseSync, op: OperationBinding, value: unknown, now = NOW + 1) =>
  run(db, () => answerV2Challenge(db, op, value, now));
function correct(db: DatabaseSync, op: OperationBinding, options: string[]): string[] {
  const hash = db.prepare("SELECT answer_digest FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId)?.answer_digest;
  const found = options.find((item) => digest(JSON.stringify([item])) === hash);
  if (!found) throw new Error("expected single answer");
  return [found];
}
const progress = (db: DatabaseSync, id: string) => db.prepare("SELECT state, grant_hash FROM study_progress_v2 WHERE assessment_id = ?").get(id);

it("opens idempotently and switches to accessible once after a wrong answer", () => {
  const db = setup();
  const op = seed(db);
  const first = open(db, op);
  expect(first.question.kind).toBe("logic");
  expect(open(db, op, false, NOW + 500)).toEqual(first);
  expect(answer(db, op, ["not-an-option"])).toEqual({ status: "wrong", attemptsRemaining: 2 });
  const alt = open(db, op, true, NOW + 20);
  expect(alt.question.kind).toBe("accessible");
  expect(alt).toMatchObject({ deadlineAtMs: first.deadlineAtMs, attemptsRemaining: 2 });
  expect(open(db, op, true, NOW + 30).question).toEqual(alt.question);
  expect(open(db, op, false, NOW + 40).question).toEqual(alt.question);
  for (const bad of [null, "x", [], [""], [1], ["a", "a"]]) expect(() => answer(db, op, bad)).toThrow();
  const row = db.prepare("SELECT failures, state FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId);
  expect(row).toMatchObject({ failures: 1, state: "open" });
});

it("enforces expiry, withdrawn consent, matching binding and separate cancel", () => {
  const db = setup();
  const op = seed(db);
  open(db, op);
  expect(() => answer(db, op, ["x"], NOW + 60_000)).toThrow();
  expect(progress(db, op.assessmentId)?.state).toBe("pending");
  db.prepare("UPDATE study_sessions SET consent_active = 0 WHERE study_session_id = 's1'").run();
  expect(() => open(db, op)).toThrow();
  expect(() => answer(db, op, ["x"])).toThrow();
  expect(() => transaction(db, () => cancelV2Challenge(db, op, NOW + 2))).toThrow();
  const bad = { ...op, operationId: "other" };
  expect(() => open(db, bad)).toThrow();
  expect(() => answer(db, bad, ["x"])).toThrow();
  db.prepare("UPDATE study_sessions SET consent_active = 1 WHERE study_session_id = 's1'").run();
  const shortDb = setup();
  const short = seed(shortDb, "catalog_search", undefined, NOW + 5_000);
  expect(open(shortDb, short).deadlineAtMs).toBe(NOW + 5_000);
  expect(() => answer(shortDb, short, ["x"], NOW + 5_000)).toThrow();
  transaction(db, () => cancelV2Challenge(db, op, NOW + 4));
  expect(progress(db, op.assessmentId)?.state).toBe("cancelled");
  expect(() => open(db, op)).toThrow();
});

it("rejects context task mismatch with valid consent", () => {
  const db = setup();
  const op = seed(db);
  expect(() => openV2Challenge(db, op, { ...CTX, taskId: "synthetic_form" }, NOW))
    .toThrow("CONTEXT_MISMATCH");
  expect(progress(db, op.assessmentId)).toBeUndefined();
});

it("passes with one grant without committing and commits once", () => {
  const db = setup();
  for (const task of ["catalog_search", "synthetic_form"] as const) {
    const earlier = seed(db, task);
    transaction(db, () => startProgress(db, earlier, "pass", NOW));
    transaction(db, () => completeProgress(db, earlier, NOW + 1));
  }
  const op = seed(db, "sample_vote", "a"); const view = open(db, op);
  const result = answer(db, op, correct(db, op, view.question.options), NOW + 2);
  if (result.status !== "passed") throw new Error("expected pass");
  expect(progress(db, op.assessmentId)).toMatchObject({ state: "passed", grant_hash: digest(result.grant) });
  const commits = () => db.prepare("SELECT COUNT(*) AS n FROM study_vote_commits_v1 WHERE assessment_id = ?").get(op.assessmentId)?.n;
  expect(commits()).toBe(0);
  expect(() => answer(db, op, correct(db, op, view.question.options))).toThrow();
  transaction(db, () => completeProgress(db, op, NOW + 10, result.grant));
  expect(progress(db, op.assessmentId)?.state).toBe("completed");
  expect(() => transaction(db, () => completeProgress(db, op, NOW + 11, result.grant))).toThrow();
  expect(commits()).toBe(1);
});

it("returns third-wrong failure without rollback and cascades rows on delete", () => {
  const db = setup();
  const op = seed(db);
  open(db, op);
  expect(answer(db, op, ["wrong-1"])).toEqual({ status: "wrong", attemptsRemaining: 2 });
  expect(answer(db, op, ["wrong-2"])).toEqual({ status: "wrong", attemptsRemaining: 1 });
  expect(answer(db, op, ["wrong-3"], NOW + 2)).toEqual({ status: "failed" });
  expect(progress(db, op.assessmentId)).toMatchObject({ state: "failed" });
  for (const retry of [() => open(db, op), () => answer(db, op, ["x"])]) expect(retry).toThrow();
  const columns = db.prepare("PRAGMA table_info(study_challenges_v2)").all().map((col) => col.name);
  expect(columns).not.toContain("answer");
  const stored = db.prepare("SELECT question_json, answer_digest FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId);
  expect(stored?.answer_digest).toMatch(/^[0-9a-f]{64}$/);
  expect(String(stored?.question_json)).not.toContain('"answer"');
  transaction(db, () => { db.prepare("DELETE FROM study_decisions_v1 WHERE assessment_id = ?").run(op.assessmentId); });
  expect([db.prepare("SELECT 1 FROM study_challenges_v2 WHERE assessment_id = ?").get(op.assessmentId), progress(db, op.assessmentId)]).toEqual([undefined, undefined]);
  expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
});
