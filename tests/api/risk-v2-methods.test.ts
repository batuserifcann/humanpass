import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import type { StudyTaskId } from "@/lib/study/contracts";
import type { ChallengeContext, ChallengeKind } from "@/lib/risk/v2/challenges";
import { bindingHash, digest, payloadHash, type OperationBinding, type VoteOption } from "@/lib/study/operation";
import { prepareDecisions, transaction } from "@/lib/server/research-operations";
import { nonVotePayloadHash, prepareProgress } from "@/lib/server/risk-v2-progress";
import {
  answerV2Challenge, cancelV2Challenge, openV2Challenge, prepareV2Challenges, type V2ChallengeView,
} from "@/lib/server/risk-v2-challenge";

type Question = V2ChallengeView["question"];
type Case = { kind: ChallengeKind; ctx: ChallengeContext; option?: VoteOption; comparator?: "math" };

const NOW = 1_000;
let seq = 0;
const dbs: DatabaseSync[] = [];
afterEach(() => { for (const db of dbs.splice(0)) db.close(); });

const CASES: readonly Case[] = [
  { kind: "context", ctx: { taskId: "catalog_search", band: "medium", method: "pen", product: "kalem" } },
  { kind: "order", ctx: { taskId: "catalog_search", band: "high", method: "pen", product: null } },
  { kind: "logic", ctx: { taskId: "catalog_search", band: "medium", method: "pen", product: null } },
  { kind: "interaction", ctx: { taskId: "catalog_search", band: null, method: "touch", product: null } },
  { kind: "accessible", ctx: { taskId: "catalog_search", band: "medium", method: "keyboard", product: null } },
  { kind: "math", ctx: { taskId: "catalog_search", band: "medium", method: "pen", product: null }, comparator: "math" },
];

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

const openAt = (db: DatabaseSync, op: OperationBinding, ctx: ChallengeContext, now = NOW, alternative = false, comparator?: "math") =>
  run(db, () => openV2Challenge(db, op, ctx, now, alternative, comparator));
const answerAt = (db: DatabaseSync, op: OperationBinding, value: unknown, now = NOW + 1) =>
  run(db, () => answerV2Challenge(db, op, value, now));
const progress = (db: DatabaseSync, id: string) =>
  db.prepare("SELECT state, grant_hash FROM study_progress_v2 WHERE assessment_id = ?").get(id);
const rowOf = (db: DatabaseSync, id: string) =>
  db.prepare("SELECT * FROM study_challenges_v2 WHERE assessment_id = ?").get(id);

function solve(q: Question): string[] {
  if (q.prompt.includes("alfabetik")) return [...q.options].sort((a, b) => a.localeCompare(b, "tr"));
  const [a = 0, b = 0] = (q.prompt.match(/\d+/g) ?? []).map(Number);
  let answer: string | undefined;
  if (q.prompt.includes("toplamı")) {
    answer = String(a + b);
  } else if (q.prompt.includes("arasındaki tam sayı")) {
    answer = q.options.find((o) => Number(o) > a && Number(o) < b);
  } else {
    answer = q.options.find((o) => q.prompt.includes(o));
  }
  if (!answer || !q.options.includes(answer)) throw new Error(`cannot solve prompt: ${q.prompt}`);
  return [answer];
}

function wrongOf(q: Question): string[] {
  if (q.prompt.includes("alfabetik")) return [...q.options].sort((a, b) => b.localeCompare(a, "tr"));
  const right = new Set(solve(q));
  const pick = q.options.find((o) => !right.has(o));
  if (!pick) throw new Error(`no wrong option for prompt: ${q.prompt}`);
  return [pick];
}

for (const c of CASES) {
  it(`${c.kind}: passes after a wrong answer and preserves original kind, version and start time`, () => {
    const db = setup();
    const op = seed(db, c.ctx.taskId, c.option);
    const first = openAt(db, op, c.ctx, NOW, false, c.comparator);
    expect(first).toMatchObject({ question: { kind: c.kind }, attemptsRemaining: 3, alternative: false, deadlineAtMs: NOW + 60_000 });
    expect(openAt(db, op, c.ctx, NOW + 100)).toEqual(first);
    expect(openAt(db, op, c.ctx, NOW + 120, false, "math")).toEqual(first);
    expect(answerAt(db, op, wrongOf(first.question), NOW + 150)).toEqual({ status: "wrong", attemptsRemaining: 2 });
    expect(openAt(db, op, c.ctx, NOW + 180, false, c.comparator)).toEqual({ ...first, attemptsRemaining: 2 });
    const res = answerAt(db, op, solve(first.question), NOW + 200);
    if (res.status !== "passed") throw new Error("expected pass");
    expect(progress(db, op.assessmentId)).toMatchObject({ state: "passed", grant_hash: digest(res.grant) });
    expect(rowOf(db, op.assessmentId)).toMatchObject({
      kind: c.kind, version: "lab-v2-1", started_at_ms: NOW, deadline_at_ms: first.deadlineAtMs, failures: 1, state: "passed",
    });
  });

  it(`${c.kind}: cancel closes challenge and blocks repeat open and answer`, () => {
    const db = setup();
    const op = seed(db, c.ctx.taskId, c.option);
    const view = openAt(db, op, c.ctx, NOW, false, c.comparator);
    transaction(db, () => cancelV2Challenge(db, op, NOW + 2));
    expect(progress(db, op.assessmentId)?.state).toBe("cancelled");
    expect(rowOf(db, op.assessmentId)).toMatchObject({ state: "cancelled", started_at_ms: NOW, version: "lab-v2-1" });
    expect(() => openAt(db, op, c.ctx, NOW + 3, false, c.comparator)).toThrow();
    expect(() => answerAt(db, op, solve(view.question), NOW + 4)).toThrow();
  });

  it(`${c.kind}: expires at challenge deadline even for correct answer`, () => {
    const db = setup();
    const op = seed(db, c.ctx.taskId, c.option);
    const view = openAt(db, op, c.ctx, NOW, false, c.comparator);
    expect(view.deadlineAtMs).toBe(NOW + 60_000);
    expect(() => answerAt(db, op, solve(view.question), view.deadlineAtMs)).toThrow("CHALLENGE_EXPIRED");
    expect(() => openAt(db, op, c.ctx, view.deadlineAtMs, false, c.comparator)).toThrow("CHALLENGE_EXPIRED");
    expect(progress(db, op.assessmentId)?.state).toBe("pending");
  });

  it(`${c.kind}: fails on third wrong answer and blocks retry`, () => {
    const db = setup();
    const op = seed(db, c.ctx.taskId, c.option);
    const view = openAt(db, op, c.ctx, NOW, false, c.comparator);
    expect(answerAt(db, op, wrongOf(view.question), NOW + 1)).toEqual({ status: "wrong", attemptsRemaining: 2 });
    expect(answerAt(db, op, wrongOf(view.question), NOW + 2)).toEqual({ status: "wrong", attemptsRemaining: 1 });
    expect(answerAt(db, op, wrongOf(view.question), NOW + 3)).toEqual({ status: "failed" });
    expect(progress(db, op.assessmentId)?.state).toBe("failed");
    expect(rowOf(db, op.assessmentId)).toMatchObject({ failures: 3, state: "failed" });
    expect(() => openAt(db, op, c.ctx, NOW + 4, false, c.comparator)).toThrow();
    expect(() => answerAt(db, op, solve(view.question), NOW + 5)).toThrow();
  });

  it(`${c.kind}: rejects different context by digest on repeat without mutating open challenge`, () => {
    const db = setup();
    const op = seed(db, c.ctx.taskId, c.option);
    const view = openAt(db, op, c.ctx, NOW, false, c.comparator);
    const otherCtx: ChallengeContext = { ...c.ctx, method: c.ctx.method === "pen" ? "keyboard" : "pen" };
    expect(() => openAt(db, op, otherCtx, NOW + 10, false, c.comparator)).toThrow("CONTEXT_MISMATCH");
    expect(() => openAt(db, op, otherCtx, NOW + 11, true, c.comparator)).toThrow("CONTEXT_MISMATCH");
    expect(() => openAt(db, op, { ...c.ctx, product: c.ctx.product === null ? "defter" : null }, NOW + 12, false, c.comparator))
      .toThrow("CONTEXT_MISMATCH");
    expect(rowOf(db, op.assessmentId)).toMatchObject({ failures: 0, alternative: 0, state: "open" });
    expect(answerAt(db, op, solve(view.question), NOW + 20).status).toBe("passed");
  });
}

it("switches to accessible with math comparator without resetting kind record, version, start time or deadline", () => {
  const db = setup();
  const ctx: ChallengeContext = { taskId: "catalog_search", band: "medium", method: "pen", product: null };
  const op = seed(db);
  const first = openAt(db, op, ctx, NOW, false);
  expect(first.question.kind).toBe("logic");
  expect(answerAt(db, op, wrongOf(first.question), NOW + 5)).toEqual({ status: "wrong", attemptsRemaining: 2 });
  const switched = openAt(db, op, ctx, NOW + 20, true, "math");
  expect(switched).toMatchObject({
    question: { kind: "accessible" }, alternative: true, attemptsRemaining: 2, deadlineAtMs: first.deadlineAtMs,
  });
  expect(openAt(db, op, ctx, NOW + 30, false, "math")).toEqual(switched);
  expect(rowOf(db, op.assessmentId)).toMatchObject({
    kind: "logic", version: "lab-v2-1", started_at_ms: NOW, deadline_at_ms: first.deadlineAtMs, failures: 1, alternative: 1,
  });
  expect(answerAt(db, op, solve(switched.question), NOW + 40).status).toBe("passed");
});

it("matches repeat context digest independent of key order and applies math comparator only on first open", () => {
  const db = setup();
  const ctx: ChallengeContext = { taskId: "catalog_search", band: "medium", method: "pen", product: "kitap" };
  const op = seed(db);
  const first = openAt(db, op, ctx, NOW, false, "math");
  expect(first.question.kind).toBe("math");
  const reordered: ChallengeContext = { product: "kitap", method: "pen", band: "medium", taskId: "catalog_search" };
  expect(openAt(db, op, reordered, NOW + 50)).toEqual(first);
});
