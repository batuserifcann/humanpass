import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, expect, it } from "vitest";
import type { StudyTaskId } from "@/lib/study/contracts";
import { bindingHash, digest, payloadHash, type OperationBinding, type VoteOption } from "@/lib/study/operation";
import { prepareDecisions, StudyError, transaction } from "@/lib/server/research-operations";
import {
  completeProgress, finishProgress, nonVotePayloadHash, prepareProgress, startProgress, visitStopped,
} from "@/lib/server/risk-v2-progress";

const NOW = 1_000;
const TASKS = ["catalog_search", "synthetic_form", "sample_vote"] as const;
type Task = (typeof TASKS)[number];
let seq = 0;
const dbs: DatabaseSync[] = [];
const dirs: string[] = [];

afterEach(() => {
  for (const db of dbs.splice(0)) {
    if (db.isTransaction) db.exec("ROLLBACK");
    db.close();
  }
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function openDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  dbs.push(db);
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 0");
  db.exec("PRAGMA journal_mode = WAL");
  return db;
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "risk-v2-race-"));
  dirs.push(dir);
  const file = join(dir, "study.sqlite");
  const db1 = openDb(file);
  db1.exec("CREATE TABLE study_sessions (study_session_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL, expires_at_ms INTEGER NOT NULL, consent_active INTEGER NOT NULL) STRICT");
  prepareDecisions(db1);
  prepareProgress(db1);
  db1.prepare("INSERT INTO study_sessions VALUES (?, ?, ?, ?)").run("s1", "s1-hash", NOW + 600_000, 1);
  const db2 = openDb(file);
  return { db1, db2 };
}

function seed(db: DatabaseSync, taskId: StudyTaskId, option: VoteOption = "a"): OperationBinding {
  const op: OperationBinding = {
    studySessionId: "s1", operationId: `op-${++seq}`, assessmentId: `as-${seq}`, taskId,
    payloadHash: taskId === "sample_vote" ? payloadHash(option) : nonVotePayloadHash(taskId),
    expiresAtMs: NOW + 60_000,
  };
  const json = JSON.stringify({ state: "low_risk", automationScore: 0.1 });
  db.prepare("INSERT INTO study_decisions_v1 (study_session_id, operation_id, assessment_id, task_id, payload_hash, binding_hash, expires_at_ms, decision_json, decision_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(op.studySessionId, op.operationId, op.assessmentId, op.taskId, op.payloadHash, bindingHash(op), op.expiresAtMs, json, digest(json));
  return op;
}

const tx = (db: DatabaseSync, work: () => void) => transaction(db, work);
const begin = (db: DatabaseSync, op: OperationBinding, rec: "pass" | "observe" | "verify" = "pass") =>
  tx(db, () => startProgress(db, op, rec, NOW));
const complete = (db: DatabaseSync, op: OperationBinding, grant?: string, now = NOW + 10) =>
  tx(db, () => completeProgress(db, op, now, grant));

function finish(db: DatabaseSync, op: OperationBinding, outcome: Parameters<typeof finishProgress>[2]) {
  let grant: string | undefined;
  tx(db, () => { grant = finishProgress(db, op, outcome, NOW + 1); });
  return grant;
}

function mustGrant(value?: string): string {
  if (!value) throw new Error("expected grant");
  return value;
}

function expectInvalidProgress(run: () => void, message = "INVALID_PROGRESS_STATE"): void {
  let error: unknown;
  try {
    run();
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(StudyError);
  expect(error).toMatchObject({ message, status: 409 });
}

function completePrior(db: DatabaseSync, task: Task): void {
  for (const earlier of TASKS.slice(0, TASKS.indexOf(task))) {
    const op = seed(db, earlier);
    begin(db, op);
    complete(db, op);
  }
}

it.each(TASKS)("allows only one concurrent completion for %s", (task) => {
  const { db1, db2 } = setup();
  completePrior(db1, task);
  const op = seed(db1, task);
  begin(db1, op, "verify");
  const grant = mustGrant(finish(db1, op, "passed"));

  db1.exec("BEGIN IMMEDIATE");
  completeProgress(db1, op, NOW + 10, grant);
  expect(() => db2.exec("BEGIN IMMEDIATE")).toThrow(/database is locked|busy/i);
  db1.exec("COMMIT");

  expectInvalidProgress(() => tx(db2, () => completeProgress(db2, op, NOW + 20, grant)));
  const select = "SELECT state, grant_hash, completed_at_ms FROM study_progress_v2 WHERE study_session_id = ? AND task_id = ?";
  const expected = [{ state: "completed", grant_hash: null, completed_at_ms: NOW + 10 }];
  expect(db1.prepare(select).all("s1", task)).toEqual(expected);
  expect(db2.prepare(select).all("s1", task)).toEqual(expected);
  expect(db2.prepare("SELECT assessment_id, option_id FROM study_vote_commits_v1").all()).toEqual(
    task === "sample_vote" ? [{ assessment_id: op.assessmentId, option_id: "a" }] : [],
  );
});

function checkTerminalFailure(task: Task): void {
  const { db1, db2 } = setup();
  completePrior(db1, task);
  const op = seed(db1, task);
  begin(db1, op, "verify");
  expect(finish(db1, op, "failed")).toBeUndefined();

  const select = "SELECT state, grant_hash, completed_at_ms FROM study_progress_v2 WHERE assessment_id = ?";
  const failed = [{ state: "failed", grant_hash: null, completed_at_ms: null }];
  expect(db2.prepare(select).all(op.assessmentId)).toEqual(failed);
  expect(visitStopped(db2, "s1")).toBe(true);

  expectInvalidProgress(() => tx(db2, () => completeProgress(db2, op, NOW + 20, "no-grant")), "VISIT_STOPPED");
  expectInvalidProgress(() => tx(db2, () => finishProgress(db2, op, "passed", NOW + 20)), "VISIT_STOPPED");
  expect(db1.prepare(select).all(op.assessmentId)).toEqual(failed);
  expect(db2.prepare(select).all(op.assessmentId)).toEqual(failed);
  expect(visitStopped(db2, "s1")).toBe(true);
  expect(db2.prepare("SELECT COUNT(*) AS count FROM study_vote_commits_v1").get()).toMatchObject({ count: 0 });
}

it("keeps catalog_search failure terminal with no grant across connections", () => checkTerminalFailure("catalog_search"));
it("keeps synthetic_form failure terminal with no grant across connections", () => checkTerminalFailure("synthetic_form"));
it("keeps sample_vote failure terminal with no grant across connections", () => checkTerminalFailure("sample_vote"));
