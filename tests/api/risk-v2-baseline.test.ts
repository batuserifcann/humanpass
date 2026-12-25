import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION } from "@/lib/study/contracts";
import { assessOperation, prepareDecisions } from "@/lib/server/research-operations";
import { summarizeOperation } from "@/lib/study/server-features";
import { policy, visit } from "@/tests/fixtures/measurement-v1";

const HASH = "synthetic-session-hash";
const START = visit.observations[0].receivedAtMs + 10_000;
const ENV = ["HUMANPASS_MEASUREMENTS", "HUMANPASS_STUDY_PHASE", "HUMANPASS_BLIND", "HUMANPASS_G3"] as const;
const savedEnv = ENV.map((key) => ({ key, value: process.env[key] }));
const cases = [
  { op: visit.session.operations[0], cutoff: 2, durationMs: 1230, score: 0, state: "low_risk", browser: [1, 4], server: [1, 2] },
  { op: visit.session.operations[1], cutoff: 4, durationMs: 750, score: 0.15, state: "low_risk", browser: [5, 9], server: [3, 4] },
  { op: visit.session.operations[2], cutoff: 6, durationMs: 500, score: 0.3, state: "needs_verification", browser: [10, 11], server: [5, 6] },
] as const;

type Row = (typeof cases)[number];
const requestOf = (row: Row) =>
  row.op.taskId === "sample_vote"
    ? { operationId: row.op.operationId, optionId: "a" as const }
    : { operationId: row.op.operationId };

function setGate(on: boolean, patch: Record<string, string | undefined> = {}) {
  process.env.HUMANPASS_MEASUREMENTS = on ? "1" : "0";
  process.env.HUMANPASS_STUDY_PHASE = "rehearsal";
  delete process.env.HUMANPASS_BLIND;
  delete process.env.HUMANPASS_G3;
  for (const key of ENV) {
    const value = patch[key];
    if (value !== undefined) process.env[key] = value;
  }
}

let nowMs = START;
const dbs: DatabaseSync[] = [];

function openDb(): DatabaseSync {
  const db = new DatabaseSync(":memory:");
  dbs.push(db);
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE study_sessions (study_session_id TEXT PRIMARY KEY, session_hash TEXT NOT NULL,
      consent_active INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL) STRICT;
    CREATE TABLE study_operation_evidence_v1 (operation_id TEXT PRIMARY KEY,
      study_session_id TEXT NOT NULL REFERENCES study_sessions(study_session_id) ON DELETE CASCADE,
      task_id TEXT NOT NULL, evidence_json TEXT NOT NULL, schema_version INTEGER NOT NULL,
      task_version INTEGER NOT NULL) STRICT;`);
  db.prepare("INSERT INTO study_sessions VALUES (?, ?, 1, ?)").run(visit.session.studySessionId, HASH, START + 3_600_000);
  prepareDecisions(db);
  for (const row of cases) {
    const { evidence } = summarizeOperation(visit, row.op.operationId, row.cutoff);
    db.prepare("INSERT INTO study_operation_evidence_v1 VALUES (?, ?, ?, ?, ?, ?)")
      .run(row.op.operationId, visit.session.studySessionId, row.op.taskId, JSON.stringify(evidence),
        STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION);
  }
  return db;
}

beforeEach(() => {
  nowMs = START;
  vi.spyOn(Date, "now").mockImplementation(() => nowMs);
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const db of dbs.splice(0)) db.close();
  for (const { key, value } of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("risk v1 measurement baseline", () => {
  it.each([false, true])("matches expected V1, retry and storage with measurements=%s", (on) => {
    setGate(on);
    const db = openDb();
    for (const row of cases) {
      nowMs = START;
      const { evidence } = summarizeOperation(visit, row.op.operationId, row.cutoff);
      const window = { browserSeq: { first: row.browser[0], last: row.browser[1] }, serverSeq: { first: row.server[0], last: row.server[1] } };
      expect(evidence.features).toEqual({ durationMs: row.durationMs, requestCount: 2, duplicateCount: 0, failedCount: 0 });
      expect(evidence.evidenceWindow).toEqual(window);
      const first = assessOperation(db, HASH, requestOf(row), policy);
      expect(first.assessment.state).toBe(row.state);
      expect(first.assessment.evidenceWindow).toEqual(window);
      expect(first.assessment.automationScore).toBeCloseTo(row.score);
      db.prepare("UPDATE study_operation_evidence_v1 SET evidence_json = ? WHERE operation_id = ?").run("{}", row.op.operationId);
      nowMs += 5_000;
      expect(assessOperation(db, HASH, requestOf(row), policy)).toEqual(first);
    }
    if (on) {
      expect(db.prepare("SELECT * FROM study_measurements_v2").all()).toEqual([]);
      const cuts = db.prepare("SELECT assessment_id, seq, loss FROM study_measurement_cutoffs_v2").all();
      expect(cuts).toHaveLength(3);
      for (const c of cuts) expect(c).toMatchObject({ seq: 0, loss: "missing" });
      expect(new Set(cuts.map((c) => c["assessment_id"])).size).toBe(3);
    } else {
      expect(db.prepare("SELECT name FROM sqlite_master WHERE name IN ('study_measurements_v2', 'study_measurement_cutoffs_v2')").all()).toEqual([]);
    }
  });

  it("yields the same V1 decision with measurements disabled and enabled", () => {
    const run = (on: boolean) => {
      setGate(on);
      const db = openDb();
      return cases.map((row) => assessOperation(db, HASH, requestOf(row), policy));
    };
    const strip = (r: ReturnType<typeof assessOperation>) => ({ ...r, assessment: { ...r.assessment, assessmentId: HASH } });
    expect(run(true).map(strip)).toEqual(run(false).map(strip));
  });

  it.each([
    { name: "G3", patch: { HUMANPASS_G3: "1" } },
    { name: "blind", patch: { HUMANPASS_BLIND: "1" } },
    { name: "outside rehearsal", patch: { HUMANPASS_STUDY_PHASE: "live" } },
  ])("keeps measurements off for $name gate", ({ patch }) => {
    setGate(true, patch);
    const db = openDb();
    const { assessment } = assessOperation(db, HASH, requestOf(cases[0]), policy);
    expect(assessment.state).toBe("low_risk");
    expect(db.prepare("SELECT name FROM sqlite_master WHERE name IN ('study_measurements_v2', 'study_measurement_cutoffs_v2')").all()).toEqual([]);
  });
});
