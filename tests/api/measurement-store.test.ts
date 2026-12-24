import type { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { enabled, freezeMeasurements, prepareMeasurements } from "@/lib/server/measurement-store";

const { DatabaseSync: NodeDatabaseSync } = process.getBuiltinModule(
  "node:sqlite"
) as typeof import("node:sqlite");

const ENV_KEYS = [
  "HUMANPASS_MEASUREMENTS",
  "HUMANPASS_STUDY_PHASE",
  "HUMANPASS_BLIND",
  "HUMANPASS_G3",
] as const;

type EnvKey = (typeof ENV_KEYS)[number];

let savedEnv: Partial<Record<EnvKey, string>> = {};
const dbs: DatabaseSync[] = [];

function setFlags(overrides: Partial<Record<EnvKey, string>> = {}): void {
  const flags: Record<EnvKey, string | undefined> = {
    HUMANPASS_MEASUREMENTS: "1",
    HUMANPASS_STUDY_PHASE: "rehearsal",
    HUMANPASS_BLIND: undefined,
    HUMANPASS_G3: undefined,
    ...overrides,
  };
  for (const key of ENV_KEYS) {
    const value = flags[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function openDb(): DatabaseSync {
  const db = new NodeDatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  dbs.push(db);
  return db;
}

beforeEach(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) {
    const value = process.env[key];
    if (value !== undefined) savedEnv[key] = value;
    delete process.env[key];
  }
});

afterEach(() => {
  for (const db of dbs.splice(0)) db.close();
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("measurement-store", () => {
  it("enables only for rehearsal measurements when not blind or G3", () => {
    setFlags();
    expect(enabled()).toBe(true);
    setFlags({ HUMANPASS_BLIND: "0" });
    expect(enabled()).toBe(true);
    setFlags({ HUMANPASS_MEASUREMENTS: "0" });
    expect(enabled()).toBe(false);
    setFlags({ HUMANPASS_STUDY_PHASE: "main" });
    expect(enabled()).toBe(false);
    setFlags({ HUMANPASS_BLIND: "1" });
    expect(enabled()).toBe(false);
    setFlags({ HUMANPASS_G3: "1" });
    expect(enabled()).toBe(false);
    setFlags({ HUMANPASS_G3: "0" });
    expect(enabled()).toBe(false);
  });

  it("skips schema creation and cutoff inserts when disabled", () => {
    const db = openDb();
    prepareMeasurements(db);
    freezeMeasurements(db, "s1", "op1", "a1", 100);
    const tables = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE name IN ('study_measurements_v2', 'study_measurement_cutoffs_v2')"
      )
      .all();
    expect(tables).toEqual([]);
  });

  it("creates STRICT tables with foreign keys and freezes matching seq or 0", () => {
    setFlags();
    const db = openDb();
    db.exec(`
      CREATE TABLE study_sessions (id TEXT PRIMARY KEY) STRICT;
      CREATE TABLE study_operation_evidence_v1 (operation_id TEXT PRIMARY KEY) STRICT;
      CREATE TABLE study_decisions_v1 (assessment_id TEXT PRIMARY KEY) STRICT;
    `);
    prepareMeasurements(db);

    const defs = db
      .prepare(
        "SELECT sql FROM sqlite_master WHERE name IN ('study_measurements_v2', 'study_measurement_cutoffs_v2')"
      )
      .all() as unknown as { sql: string }[];
    expect(defs).toHaveLength(2);
    for (const def of defs) expect(def.sql).toContain("STRICT");

    const addSession = db.prepare("INSERT INTO study_sessions (id) VALUES (?)");
    addSession.run("s1");
    addSession.run("s2");
    const addOperation = db.prepare("INSERT INTO study_operation_evidence_v1 (operation_id) VALUES (?)");
    for (const op of ["op1", "op2", "op3"]) addOperation.run(op);

    const addMeasurement = db.prepare(
      "INSERT INTO study_measurements_v2 (study_session_id, operation_id, seq, received_at_ms, payload, summary) VALUES (?, ?, ?, ?, ?, ?)"
    );
    expect(() => addMeasurement.run("missing", "op1", 1, 10, "{}", "s")).toThrow(/FOREIGN KEY/i);
    expect(() => addMeasurement.run("s1", "missing", 1, 10, "{}", "s")).toThrow(/FOREIGN KEY/i);

    addMeasurement.run("s1", "op1", 4, 100, '{"a":1}', "first");
    expect(() => addMeasurement.run("s1", "op2", 4, 110, "{}", "dup")).toThrow(/UNIQUE/i);
    expect(() => addMeasurement.run("s1", "op2", "seven", 150, "{}", "bad")).toThrow();
    addMeasurement.run("s1", "op2", 7, 150, "{}", "second");

    expect(() =>
      db
        .prepare("INSERT INTO study_measurement_cutoffs_v2 (assessment_id, seq) VALUES (?, ?)")
        .run("missing", 0)
    ).toThrow(/FOREIGN KEY/i);

    const addDecision = db.prepare("INSERT INTO study_decisions_v1 (assessment_id) VALUES (?)");
    for (const id of ["a_at", "a_before", "a_missing_op", "a_wrong_session"]) addDecision.run(id);

    freezeMeasurements(db, "s1", "op1", "a_before", 99);
    freezeMeasurements(db, "s1", "op1", "a_at", 100);
    freezeMeasurements(db, "s2", "op1", "a_wrong_session", 100);
    freezeMeasurements(db, "s1", "missing", "a_missing_op", 1000);

    const rows = db
      .prepare("SELECT assessment_id, seq FROM study_measurement_cutoffs_v2")
      .all() as unknown as {
      assessment_id: string;
      seq: number;
    }[];
    expect(Object.fromEntries(rows.map((r) => [r.assessment_id, r.seq]))).toEqual({
      a_at: 4,
      a_before: 0,
      a_missing_op: 0,
      a_wrong_session: 0,
    });

    addMeasurement.run("s1", "op3", 9, 120, "{}", "third");
    db.prepare("DELETE FROM study_operation_evidence_v1 WHERE operation_id = ?").run("op3");
    const countMeasurements = () =>
      (db.prepare("SELECT COUNT(*) AS n FROM study_measurements_v2").get() as unknown as { n: number }).n;
    expect(countMeasurements()).toBe(2);
    db.prepare("DELETE FROM study_sessions WHERE id = ?").run("s1");
    expect(countMeasurements()).toBe(0);

    db.prepare("DELETE FROM study_decisions_v1 WHERE assessment_id = ?").run("a_at");
    const remaining = db
      .prepare("SELECT assessment_id FROM study_measurement_cutoffs_v2 ORDER BY assessment_id")
      .all() as unknown as {
      assessment_id: string;
    }[];
    expect(remaining.map((r) => r.assessment_id)).toEqual(["a_before", "a_missing_op", "a_wrong_session"]);
  });
});
