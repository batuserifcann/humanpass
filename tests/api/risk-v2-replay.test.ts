import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION } from "@/lib/study/contracts";
import type { Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { assessOperation, prepareDecisions } from "@/lib/server/research-operations";
import { prepareMeasurements } from "@/lib/server/measurement-store";
import { summarizeOperation } from "@/lib/study/server-features";
import { policy, visit } from "@/tests/fixtures/measurement-v1";
import { shadowVisit } from "@/research/risk-v2-shadow";

const HASH = "synthetic-session-hash";
const START = visit.observations[0].receivedAtMs + 10_000;
const cases = [
  { op: visit.session.operations[0], cutoff: 2, durationMs: 1230 },
  { op: visit.session.operations[1], cutoff: 4, durationMs: 750 },
  { op: visit.session.operations[2], cutoff: 6, durationMs: 500 },
];
const requestOf = (op: (typeof cases)[number]["op"]) =>
  op.taskId === "sample_vote" ? { operationId: op.operationId, optionId: "a" as const } : { operationId: op.operationId };

let nowMs = START;
const dbs: DatabaseSync[] = [];

beforeEach(() => {
  nowMs = START;
  vi.spyOn(Date, "now").mockImplementation(() => nowMs);
  const env: Record<string, string> = {
    HUMANPASS_MEASUREMENTS: "1", HUMANPASS_STUDY_PHASE: "rehearsal", HUMANPASS_BLIND: "",
    HUMANPASS_G3: "", HUMANPASS_RISK_MODE: "shadow", HUMANPASS_RESEARCH_RUN: "r30-shadow", HUMANPASS_STUDY_DB: ":memory:",
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const db of dbs.splice(0)) db.close();
});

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
  prepareMeasurements(db);
  for (const row of cases) {
    const { evidence } = summarizeOperation(visit, row.op.operationId, row.cutoff);
    db.prepare("INSERT INTO study_operation_evidence_v1 VALUES (?, ?, ?, ?, ?, ?)")
      .run(row.op.operationId, visit.session.studySessionId, row.op.taskId, JSON.stringify(evidence), STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION);
  }
  return db;
}

type VisitRows = ReturnType<typeof shadowVisit>;
const byTask = (rows: VisitRows, taskId: string) => rows.find((r) => r.taskId === taskId);

const expectNoQuestionsCommits = (db: DatabaseSync) => {
  expect(db.prepare("SELECT COUNT(*) AS n FROM study_vote_commits_v1").get()).toMatchObject({ n: 0 });
  expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'study_challenges'").get()).toBeUndefined();
};

describe("risk v2 shadow replay", () => {
  it("replays deterministically from cutoffs and cascades deletion", () => {
    const db = openDb();
    const putPacket = (i: number) => {
      const row = cases[i];
      const packet: Measurement = {
        version: 2, operationId: row.op.operationId, durationMs: row.durationMs, buckets: [],
        marks: [{ kind: "cue", method: "unknown", at: 0 }, ...[10, 20, 30].map((at) => ({ kind: "key" as const, method: "keyboard" as const, at }))],
      };
      const s = summarize(packet);
      db.prepare("INSERT INTO study_measurements_v2 VALUES (?, ?, ?, ?, ?, ?)")
        .run(visit.session.studySessionId, row.op.operationId, i + 1, START - 100 + i * 10,
          JSON.stringify(packet) ?? "{}", JSON.stringify(s));
    };
    cases.forEach((_, i) => putPacket(i));
    const seen: VisitRows[] = [];
    for (const row of cases) {
      nowMs = START;
      assessOperation(db, HASH, requestOf(row.op), policy);
      seen.push(shadowVisit(db, visit.session.studySessionId));
    }
    const full = seen[2];
    expect(seen[1].slice(0, 1)).toEqual(seen[0].slice(0, 1));
    expect(full.slice(0, 2)).toEqual(seen[1].slice(0, 2));
    expect(full.map((r) => r.taskId).sort()).toEqual(["catalog_search", "sample_vote", "synthetic_form"]);
    expect(full.every((r) => r.status === "ok" && !r.historyIncomplete && r.v2 !== null)).toBe(true);
    expect(byTask(full, "catalog_search")?.v2?.recommendation).toBe("observe");
    expect(byTask(full, "synthetic_form")?.v2?.recommendation).toBe("verify");
    expect(byTask(full, "sample_vote")?.v2?.recommendation).toBe("verify");
    expect(shadowVisit(db, visit.session.studySessionId)).toEqual(full);
    expect(db.prepare("SELECT COUNT(*) AS n FROM study_decisions_v1").get()).toMatchObject({ n: 3 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM study_measurement_cutoffs_v2").get()).toMatchObject({ n: 3 });
    expectNoQuestionsCommits(db);
    db.prepare("DELETE FROM study_measurements_v2 WHERE seq = 2").run();
    expect(byTask(shadowVisit(db, visit.session.studySessionId), "sample_vote")?.historyIncomplete).toBe(true);
    putPacket(1);
    expect(shadowVisit(db, visit.session.studySessionId)).toEqual(full);
    db.prepare("UPDATE study_measurements_v2 SET payload = ? WHERE seq = 2").run("{");
    const broken = shadowVisit(db, visit.session.studySessionId);
    expect(broken.filter((r) => r.status === "invalid").map((r) => r.taskId)).toEqual(["synthetic_form"]);
    expect(byTask(broken, "sample_vote")).toMatchObject({ status: "ok", historyIncomplete: true });
    db.prepare("UPDATE study_sessions SET consent_active = 0 WHERE session_hash = ?").run(HASH);
    db.prepare("DELETE FROM study_sessions WHERE study_session_id = ?").run(visit.session.studySessionId);
    for (const t of ["study_operation_evidence_v1", "study_measurements_v2", "study_decisions_v1", "study_measurement_cutoffs_v2"]) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get()).toMatchObject({ n: 0 });
    }
  });
});
