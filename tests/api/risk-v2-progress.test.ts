import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import type { StudyTaskId } from "@/lib/study/contracts";
import { bindingHash, digest, payloadHash, type OperationBinding, type VoteOption } from "@/lib/study/operation";
import { prepareDecisions, transaction } from "@/lib/server/research-operations";
import {
  completeProgress, finishProgress, nonVotePayloadHash, prepareProgress, startProgress, visitStopped,
} from "@/lib/server/risk-v2-progress";

const NOW = 1_000;
type Rec = "pass" | "observe" | "verify";
let seq = 0;
const dbs: DatabaseSync[] = [];

afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
});

function setup() {
  const db = new DatabaseSync(":memory:");
  dbs.push(db);
  db.exec("CREATE TABLE study_sessions (study_session_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires_at_ms INTEGER NOT NULL, consent_active INTEGER NOT NULL) STRICT");
  prepareDecisions(db); prepareProgress(db);
  session(db, "s1");
  return db;
}

function session(db: DatabaseSync, id: string, consent = 1, expires = NOW + 600_000) {
  db.prepare("INSERT INTO study_sessions VALUES (?, ?, ?, ?)").run(id, `${id}-hash`, expires, consent);
}

function seed(db: DatabaseSync, sessionId: string, taskId: StudyTaskId, option?: VoteOption, expiresAtMs = NOW + 60_000): OperationBinding {
  const op: OperationBinding = { studySessionId: sessionId, operationId: `op-${++seq}`,
    assessmentId: `as-${seq}`, taskId, payloadHash: taskId === "sample_vote" ? payloadHash(option) : nonVotePayloadHash(taskId), expiresAtMs };
  const json = JSON.stringify({ state: "low_risk", automationScore: 0.1 });
  db.prepare("INSERT INTO study_decisions_v1 (study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash, expires_at_ms, decision_json, decision_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(op.studySessionId, op.operationId, op.assessmentId, op.taskId, op.payloadHash, bindingHash(op), op.expiresAtMs, json, digest(json));
  return op;
}

const tx = (db: DatabaseSync, work: () => void) => transaction(db, work);
const begin = (db: DatabaseSync, op: OperationBinding, rec: Rec = "pass") => tx(db, () => startProgress(db, op, rec, NOW));
const complete = (db: DatabaseSync, op: OperationBinding, grant?: string, now = NOW + 10) => tx(db, () => completeProgress(db, op, now, grant));
function finish(db: DatabaseSync, op: OperationBinding, outcome: Parameters<typeof finishProgress>[2]) {
  let grant: string | undefined;
  tx(db, () => { grant = finishProgress(db, op, outcome, NOW + 1); });
  return grant;
}
const mustGrant = (value?: string): string => {
  if (!value) throw new Error("expected grant");
  return value;
};
const row = (db: DatabaseSync, id: string) => db.prepare("SELECT state, grant_hash, completed_at_ms FROM study_progress_v2 WHERE assessment_id = ?").get(id);

it("enforces order, pending waits and vote-only commits", () => {
  const db = setup();
  const catalog = seed(db, "s1", "catalog_search");
  const form = seed(db, "s1", "synthetic_form");
  const vote = seed(db, "s1", "sample_vote", "a");
  expect(() => begin(db, vote)).toThrow();
  begin(db, catalog, "verify");
  expect(() => begin(db, catalog, "pass")).toThrow();
  expect(() => complete(db, catalog)).toThrow();
  expect(() => begin(db, form)).toThrow();
  const grant = mustGrant(finish(db, catalog, "passed"));
  expect(() => begin(db, form)).toThrow();
  complete(db, catalog, grant);
  begin(db, form, "observe");
  complete(db, form);
  begin(db, vote);
  complete(db, vote);
  expect(db.prepare("SELECT option_id FROM study_vote_commits_v1").all()).toEqual([{ option_id: "a" }]);
});

it("halts failed visits and distinguishes non-failure terminal outcomes", () => {
  const db = setup();
  const first = seed(db, "s1", "catalog_search");
  begin(db, first, "verify");
  expect(finish(db, first, "failed")).toBeUndefined();
  expect(visitStopped(db, "s1")).toBe(true);
  expect(() => complete(db, first)).toThrow();
  expect(() => begin(db, seed(db, "s1", "catalog_search"))).toThrow();
  for (const outcome of ["cancelled", "expired", "technical"] as const) {
    const id = `s-${outcome}`;
    session(db, id);
    const op = seed(db, id, "catalog_search");
    begin(db, op, "verify");
    expect(finish(db, op, outcome)).toBeUndefined();
    expect(visitStopped(db, id)).toBe(false);
    begin(db, op, "verify");
    expect(row(db, op.assessmentId)?.state).toBe(outcome);
    expect(() => complete(db, op)).toThrow();
  }
});

it("rejects wrong bindings, expired visits/operations and withdrawn consent", () => {
  const db = setup();
  const op = seed(db, "s1", "catalog_search");
  const bad: OperationBinding[] = [{ ...op, operationId: "other" }, { ...op, taskId: "synthetic_form" },
    { ...op, payloadHash: payloadHash("b") }, { ...op, expiresAtMs: op.expiresAtMs + 1 }, { ...op, assessmentId: "missing" }];
  for (const item of bad) expect(() => begin(db, item)).toThrow();
  expect(() => startProgress(db, op, "pass", NOW)).toThrow();
  expect(() => begin(db, seed(db, "s1", "catalog_search", undefined, NOW))).toThrow();
  session(db, "exp-visit", 1, NOW);
  expect(() => begin(db, seed(db, "exp-visit", "catalog_search"))).toThrow();
  session(db, "no-consent", 0);
  expect(() => begin(db, seed(db, "no-consent", "catalog_search"))).toThrow();
  begin(db, op);
  db.prepare("UPDATE study_sessions SET consent_active = 0 WHERE study_session_id = 's1'").run();
  expect(() => complete(db, op)).toThrow();
});

it("grants only after passed verification and consumes them once", () => {
  const db = setup();
  const op = seed(db, "s1", "catalog_search");
  begin(db, op, "verify");
  expect(row(db, op.assessmentId)?.grant_hash).toBeNull();
  const grant = mustGrant(finish(db, op, "passed"));
  expect(row(db, op.assessmentId)?.grant_hash).toBe(digest(grant));
  expect(row(db, op.assessmentId)?.grant_hash).not.toBe(grant);
  expect(() => complete(db, op)).toThrow();
  expect(() => complete(db, op, "wrong")).toThrow();
  complete(db, op, grant);
  expect(row(db, op.assessmentId)?.completed_at_ms).toBe(NOW + 10);
  expect(row(db, op.assessmentId)?.grant_hash).toBeNull();
  expect(() => complete(db, op, grant)).toThrow();
  expect(() => finish(db, op, "passed")).toThrow();
});

it("rolls back vote conflicts atomically, then completes and cascades delete", () => {
  const db = setup();
  for (const task of ["catalog_search", "synthetic_form"] as const) {
    const earlier = seed(db, "s1", task);
    begin(db, earlier);
    complete(db, earlier);
  }
  const vote = seed(db, "s1", "sample_vote", "b");
  begin(db, vote, "verify");
  const grant = mustGrant(finish(db, vote, "passed"));
  db.prepare("INSERT INTO study_vote_commits_v1 VALUES (?, 'a', ?)").run(vote.assessmentId, NOW);
  tx(db, () => {
    expect(() => completeProgress(db, vote, NOW + 20, grant)).toThrow();
    expect(row(db, vote.assessmentId)?.state).toBe("passed");
    expect(row(db, vote.assessmentId)?.grant_hash).toBe(digest(grant));
  });
  expect(row(db, vote.assessmentId)?.completed_at_ms).toBeNull();
  db.prepare("DELETE FROM study_vote_commits_v1 WHERE assessment_id = ?").run(vote.assessmentId);
  complete(db, vote, grant, NOW + 30);
  expect(db.prepare("SELECT option_id FROM study_vote_commits_v1 WHERE assessment_id = ?").get(vote.assessmentId)?.option_id).toBe("b");
  db.prepare("DELETE FROM study_decisions_v1 WHERE assessment_id = ?").run(vote.assessmentId);
  expect(row(db, vote.assessmentId)).toBeUndefined();
  expect(db.prepare("SELECT 1 FROM study_vote_commits_v1 WHERE assessment_id = ?").get(vote.assessmentId)).toBeUndefined();
});

it("denies failure, order and grant carryover to a fresh visit", () => {
  const db = setup();
  const old = seed(db, "s1", "catalog_search");
  begin(db, old, "verify");
  const oldGrant = mustGrant(finish(db, old, "passed"));
  complete(db, old, oldGrant);
  const form = seed(db, "s1", "synthetic_form");
  begin(db, form, "verify");
  finish(db, form, "failed");
  session(db, "s2");
  expect(visitStopped(db, "s2")).toBe(false);
  expect(() => begin(db, seed(db, "s2", "synthetic_form"))).toThrow();
  const fresh = seed(db, "s2", "catalog_search");
  begin(db, fresh, "verify");
  const freshGrant = mustGrant(finish(db, fresh, "passed"));
  expect(() => complete(db, fresh, oldGrant)).toThrow();
  complete(db, fresh, freshGrant);
  expect(row(db, fresh.assessmentId)?.state).toBe("completed");
  expect(visitStopped(db, "s1")).toBe(true);
});

it("prevents a failed V2 form from beginning the vote", () => {
  const db = setup();
  const catalog = seed(db, "s1", "catalog_search");
  begin(db, catalog);
  complete(db, catalog);
  const form = seed(db, "s1", "synthetic_form");
  begin(db, form, "verify");
  expect(finish(db, form, "failed")).toBeUndefined();
  expect(visitStopped(db, "s1")).toBe(true);
  const vote = seed(db, "s1", "sample_vote", "a");
  expect(() => begin(db, vote)).toThrow();
  expect(db.prepare("SELECT COUNT(*) AS count FROM study_progress_v2").get()?.count).toBe(2);
  expect(db.prepare("SELECT COUNT(*) AS count FROM study_vote_commits_v1").get()?.count).toBe(0);
});

it("leaves zero vote commits and no further progress after terminal vote failure", () => {
  const db = setup();
  for (const task of ["catalog_search", "synthetic_form"] as const) {
    const earlier = seed(db, "s1", task);
    begin(db, earlier);
    complete(db, earlier);
  }
  const vote = seed(db, "s1", "sample_vote", "b");
  begin(db, vote, "verify");
  expect(finish(db, vote, "failed")).toBeUndefined();
  expect(row(db, vote.assessmentId)?.state).toBe("failed");
  expect(visitStopped(db, "s1")).toBe(true);
  expect(() => complete(db, vote)).toThrow();
  expect(() => finish(db, vote, "passed")).toThrow();
  expect(() => begin(db, seed(db, "s1", "catalog_search"))).toThrow();
  expect(db.prepare("SELECT COUNT(*) AS count FROM study_vote_commits_v1").get()?.count).toBe(0);
  expect(db.prepare("SELECT COUNT(*) AS count FROM study_progress_v2").get()?.count).toBe(3);
});
