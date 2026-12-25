import type { DatabaseSync } from "node:sqlite";

export function enabled(): boolean {
  return (
    process.env.HUMANPASS_MEASUREMENTS === "1" &&
    process.env.HUMANPASS_STUDY_PHASE === "rehearsal" &&
    process.env.HUMANPASS_BLIND !== "1" &&
    !process.env.HUMANPASS_G3
  );
}

export function prepareMeasurements(db: DatabaseSync): void {
  if (!enabled()) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS study_measurements_v2 (
      study_session_id TEXT NOT NULL REFERENCES study_sessions ON DELETE CASCADE,
      operation_id TEXT PRIMARY KEY REFERENCES study_operation_evidence_v1 ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      received_at_ms INTEGER NOT NULL,
      payload TEXT NOT NULL,
      summary TEXT NOT NULL,
      UNIQUE (study_session_id, seq)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_measurement_cutoffs_v2 (
      assessment_id TEXT PRIMARY KEY REFERENCES study_decisions_v1(assessment_id) ON DELETE CASCADE,
      seq INTEGER NOT NULL,
      loss TEXT
    ) STRICT;
  `);
  const columns = db.prepare("PRAGMA table_info(study_measurement_cutoffs_v2)").all();
  if (!columns.some((column) => column.name === "loss")) {
    db.exec("ALTER TABLE study_measurement_cutoffs_v2 ADD COLUMN loss TEXT");
  }
}

export function freezeMeasurements(
  db: DatabaseSync,
  session: string,
  operation: string,
  assessment: string,
  now: number,
  loss = "missing"
): void {
  if (!enabled()) return;
  prepareMeasurements(db);
  db.prepare(
    `
    INSERT INTO study_measurement_cutoffs_v2 (assessment_id, seq, loss)
    SELECT ?, seq, CASE WHEN seq = 0 THEN ? ELSE NULL END
    FROM (
      SELECT COALESCE(
        (SELECT seq FROM study_measurements_v2
         WHERE study_session_id = ? AND operation_id = ? AND received_at_ms <= ?),
        0
      ) AS seq
    )
  `
  ).run(assessment, loss, session, operation, now);
}
