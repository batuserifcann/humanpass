import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION } from "@/lib/study/contracts";
import type { Measurement } from "@/lib/study/measurement-contract";
import { summarize } from "@/lib/study/measurement-summary";
import { assessOperation, prepareDecisions } from "@/lib/server/research-operations";
import { prepareMeasurements } from "@/lib/server/measurement-store";
import { summarizeOperation } from "@/lib/study/server-features";
import { policy, visit } from "@/tests/fixtures/measurement-v1";
import { snapshotVisit } from "@/research/risk-v2-snapshot";

const HASH = "synthetic-session-hash";
const SID = visit.session.studySessionId;
const START = visit.observations[0].receivedAtMs + 10_000;
const SOURCE = "r35-snapshot-a";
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
    HUMANPASS_G3: "", HUMANPASS_RISK_MODE: "shadow", HUMANPASS_RESEARCH_RUN: "r35-snapshot", HUMANPASS_STUDY_DB: ":memory:",
  };
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  for (const db of dbs.splice(0)) db.close();
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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
  db.prepare("INSERT INTO study_sessions VALUES (?, ?, 1, ?)").run(SID, HASH, START + 3_600_000);
  prepareDecisions(db);
  prepareMeasurements(db);
  for (const [i, row] of cases.entries()) {
    const { evidence } = summarizeOperation(visit, row.op.operationId, row.cutoff);
    db.prepare("INSERT INTO study_operation_evidence_v1 VALUES (?, ?, ?, ?, ?, ?)")
      .run(row.op.operationId, SID, row.op.taskId, JSON.stringify(evidence), STUDY_SCHEMA_VERSION, STUDY_TASK_VERSION);
    const packet: Measurement = {
      version: 2, operationId: row.op.operationId, durationMs: row.durationMs, buckets: [],
      marks: [{ kind: "cue", method: "unknown", at: 0 }, ...[10, 20, 30].map((at) => ({ kind: "key" as const, method: "keyboard" as const, at }))],
    };
    db.prepare("INSERT INTO study_measurements_v2 VALUES (?, ?, ?, ?, ?, ?)")
      .run(SID, row.op.operationId, i + 1, START - 100 + i * 10, JSON.stringify(packet), JSON.stringify(summarize(packet)));
  }
  for (const row of cases) {
    nowMs = START;
    assessOperation(db, HASH, requestOf(row.op), policy);
  }
  return db;
}

function tx<T>(db: DatabaseSync, run: () => T): T {
  db.exec("BEGIN");
  try {
    const result = run();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function tableExists(db: DatabaseSync): boolean {
  return isRecord(
    db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type = 'table' AND name = 'study_shadow_v2'").get(),
  );
}

function snapshotCount(db: DatabaseSync): unknown {
  return db.prepare("SELECT COUNT(*) AS n FROM study_shadow_v2").get();
}

type Rows = ReturnType<typeof snapshotVisit>;
const byTask = (rows: Rows, taskId: string) => {
  const hit = rows.find((r) => r.taskId === taskId);
  if (!hit) throw new Error(`missing task ${taskId}`);
  return hit;
};

describe("risk v2 visit snapshots", () => {
  it("captures, audits, detects source and packet changes, and cascades", () => {
    const db = openDb();
    const preAudit = snapshotVisit(db, SID, SOURCE);
    expect(preAudit).toHaveLength(3);
    expect(preAudit.every((r) => !r.matched && r.error !== null)).toBe(true);
    expect(byTask(preAudit, "catalog_search").v2?.recommendation).toBe("observe");
    expect(byTask(preAudit, "catalog_search").method).toBeNull();
    expect(byTask(preAudit, "synthetic_form").method).toBe("accessible");
    expect(byTask(preAudit, "sample_vote").method).toBe("accessible");
    expect(tableExists(db)).toBe(false);
    expect(() => snapshotVisit(db, SID, SOURCE, true)).toThrow();
    expect(tableExists(db)).toBe(false);

    const captured = tx(db, () => snapshotVisit(db, SID, SOURCE, true));
    expect(captured).toHaveLength(3);
    expect(captured.every((r) => r.status === "ok" && r.matched && r.error === null)).toBe(true);
    expect(byTask(captured, "catalog_search").method).toBeNull();
    expect(byTask(captured, "synthetic_form").method).toBe("accessible");
    expect(byTask(captured, "sample_vote").method).toBe("accessible");
    expect(snapshotCount(db)).toMatchObject({ n: 3 });
    expect(snapshotVisit(db, SID, SOURCE)).toEqual(captured);
    expect(snapshotVisit(db, SID, SOURCE)).toEqual(captured);

    const changedSource = snapshotVisit(db, SID, "r35-snapshot-b");
    expect(changedSource.every((r) => r.status === "ok" && !r.matched && r.error !== null)).toBe(true);
    const recaptured = tx(db, () => snapshotVisit(db, SID, "r35-snapshot-b", true));
    expect(recaptured.every((r) => !r.matched && r.error === "source_mismatch")).toBe(true);
    expect(snapshotCount(db)).toMatchObject({ n: 3 });
    expect(snapshotVisit(db, SID, SOURCE)).toEqual(captured);

    const formCase = cases.find((c) => c.op.taskId === "synthetic_form");
    if (!formCase) throw new Error("fixture missing synthetic_form");
    db.prepare("DELETE FROM study_measurements_v2 WHERE study_session_id = ? AND operation_id = ?")
      .run(SID, formCase.op.operationId);
    const broken = snapshotVisit(db, SID, SOURCE);
    expect(broken).toHaveLength(3);
    expect(byTask(broken, "catalog_search")).toMatchObject({ status: "ok", historyIncomplete: false, matched: true, error: null });
    const form = byTask(broken, "synthetic_form");
    expect(form).toMatchObject({ status: "invalid", matched: false });
    expect(form.error).not.toBeNull();
    expect(byTask(broken, "sample_vote")).toMatchObject({ status: "ok", historyIncomplete: true });
    expect(byTask(broken, "sample_vote").v2).not.toBeNull();
    expect(snapshotCount(db)).toMatchObject({ n: 3 });

    db.prepare("DELETE FROM study_sessions WHERE study_session_id = ?").run(SID);
    expect(snapshotCount(db)).toMatchObject({ n: 0 });
    expect(db.prepare("SELECT COUNT(*) AS n FROM study_decisions_v1").get()).toMatchObject({ n: 0 });
  });

  it("only captures valid complete items and flags other rows during capture", () => {
    const db = openDb();
    const formCase = cases.find((c) => c.op.taskId === "synthetic_form");
    if (!formCase) throw new Error("fixture missing synthetic_form");
    db.prepare("DELETE FROM study_measurements_v2 WHERE study_session_id = ? AND operation_id = ?")
      .run(SID, formCase.op.operationId);

    const captured = tx(db, () => snapshotVisit(db, SID, SOURCE, true));
    expect(byTask(captured, "catalog_search")).toMatchObject({ matched: true, error: null });
    expect(byTask(captured, "synthetic_form").matched).toBe(false);
    expect(byTask(captured, "synthetic_form").error).not.toBeNull();
    expect(byTask(captured, "sample_vote")).toMatchObject({
      status: "ok", historyIncomplete: true, matched: false,
    });
    expect(byTask(captured, "sample_vote").error).not.toBeNull();
    expect(snapshotCount(db)).toMatchObject({ n: 1 });

    const audit = snapshotVisit(db, SID, SOURCE);
    expect(byTask(audit, "catalog_search")).toMatchObject({ matched: true, error: null });
    expect(audit.filter((r) => !r.matched && r.error !== null)).toHaveLength(2);
  });

  it("enforces active consent and never writes in normal mode", () => {
    const db = openDb();
    tx(db, () => snapshotVisit(db, SID, SOURCE, true));
    db.prepare("UPDATE study_sessions SET consent_active = 0 WHERE study_session_id = ?").run(SID);
    expect(snapshotVisit(db, SID, SOURCE, true)).toEqual([]);
    expect(snapshotVisit(db, SID, SOURCE)).toEqual([]);
    expect(snapshotCount(db)).toMatchObject({ n: 3 });
  });
});
