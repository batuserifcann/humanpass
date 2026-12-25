import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { STUDY_TASKS, type StudyTaskId } from "@/lib/study/contracts";
import { shadowVisit } from "@/research/risk-v2-shadow";

const mocks = vi.hoisted(() => ({ evidence: vi.fn(), requireShadow: vi.fn(), evaluate: vi.fn() }));
vi.mock("@/lib/server/risk-v2-evidence", () => ({ readFrozenEvidence: mocks.evidence }));
vi.mock("@/lib/server/risk-v2-mode", () => ({ requireShadow: mocks.requireShadow }));
vi.mock("@/lib/risk/v2/evaluate", () => ({ evaluateV2: mocks.evaluate }));
let db: DatabaseSync;
const okJson = JSON.stringify({ state: "low_risk" });
function addRow(taskId: string, n: number, decision: string = okJson): void {
  db.prepare("INSERT INTO study_decisions_v1 VALUES ('s1', ?, ?, ?, ?)").run(`op${n}`, `as${n}`, taskId, decision);
}
const voteApplied = () => shadowVisit(db, "s1").find((i) => i.taskId === "sample_vote")?.v1AppliedCheck;
function pastEntry(taskId: StudyTaskId, order: number) {
  return {
    studySessionId: "s1", operationId: `op${order}`, taskId, completedAtMs: 50,
    order, outcome: "none", observed: false, wrongAttempts: 0,
  };
}
beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE study_sessions (study_session_id TEXT PRIMARY KEY, consent_active INTEGER NOT NULL)");
  db.exec("CREATE TABLE study_decisions_v1 (study_session_id TEXT, operation_id TEXT, assessment_id TEXT, task_id TEXT, decision_json TEXT)");
  db.exec("CREATE TABLE study_challenges (assessment_id TEXT PRIMARY KEY)");
  db.prepare("INSERT INTO study_sessions VALUES ('s1', 1)").run();
  mocks.evidence.mockReset().mockReturnValue({ boundary: { assessedAtMs: 50 } });
  mocks.requireShadow.mockReset();
  mocks.evaluate.mockReset().mockReturnValue({ verdict: "ok" });
});
afterEach(() => db.close());
it("keeps valid nonvote history, sets applied flags, and writes nothing", () => {
  STUDY_TASKS.forEach((taskId, i) => addRow(taskId, i));
  db.prepare("INSERT INTO study_challenges VALUES (?)").run(`as${STUDY_TASKS.indexOf("sample_vote")}`);
  const schema = db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY name").all();
  const rows = db.prepare("SELECT * FROM study_decisions_v1 ORDER BY rowid").all();
  const challenges = db.prepare("SELECT * FROM study_challenges").all();
  const out = shadowVisit(db, "s1");
  expect(db.prepare("SELECT type, name, sql FROM sqlite_master ORDER BY name").all()).toEqual(schema);
  expect(db.prepare("SELECT * FROM study_decisions_v1 ORDER BY rowid").all()).toEqual(rows);
  expect(db.prepare("SELECT * FROM study_challenges").all()).toEqual(challenges);
  expect(out.map((i) => i.status)).toEqual(STUDY_TASKS.map(() => "ok"));
  expect(out.every((i) => !i.historyIncomplete)).toBe(true);
  expect(out.filter((i) => i.taskId !== "sample_vote").slice(0, 2).map((i) => i.v1AppliedCheck)).toEqual([false, false]);
  expect(voteApplied()).toBe(true);
  const past: unknown[] = [];
  STUDY_TASKS.forEach((taskId, order) => {
    expect(mocks.evaluate).toHaveBeenNthCalledWith(order + 1, expect.anything(), order, [...past]);
    if (taskId !== "sample_vote") past.push(pastEntry(taskId, order));
  });
});
it("marks missing middle decisions on later rows via task index mismatch", () => {
  const flags: boolean[] = [];
  for (const [i, taskId] of STUDY_TASKS.slice(0, 4).entries()) {
    if (i === 1) continue;
    addRow(taskId, i);
    flags.push(i !== 0);
  }
  const out = shadowVisit(db, "s1");
  expect(out.length).toBeGreaterThan(1);
  expect(out.map((o) => o.historyIncomplete)).toEqual(flags);
  expect(out.every((o) => o.status === "ok")).toBe(true);
});
it("marks invalid middle decisions on later rows and excludes them from past", () => {
  const badIndex = Math.max(1, STUDY_TASKS.findIndex(
    (t, i) => i > 0 && i < STUDY_TASKS.length - 1 && t !== "sample_vote",
  ));
  const seq = STUDY_TASKS.slice(0, badIndex + 2);
  seq.forEach((taskId, i) => addRow(taskId, i, i === badIndex ? "{bad" : okJson));
  const out = shadowVisit(db, "s1");
  expect(out.map((o) => o.status)).toEqual(seq.map((_, i) => (i === badIndex ? "invalid" : "ok")));
  expect(out.map((o) => o.historyIncomplete)).toEqual(seq.map((_, i) => (i === badIndex ? false : i > badIndex)));
  expect(out[badIndex]).toMatchObject({ v1State: null, v1RequiresCheck: null, v1AppliedCheck: null, v2: null });
  const past: unknown[] = [];
  seq.forEach((taskId, i) => {
    if (i !== badIndex && taskId !== "sample_vote") past.push(pastEntry(taskId, i));
  });
  expect(mocks.evaluate).toHaveBeenCalledTimes(seq.length - 1);
  expect(mocks.evaluate).toHaveBeenLastCalledWith(expect.anything(), seq.length - 1, past);
});
it("applies vote checks only for existing rows in exact study_challenges table", () => {
  addRow("sample_vote", 99);
  db.exec("DROP TABLE study_challenges");
  db.exec("CREATE TABLE other_challenges (assessment_id TEXT PRIMARY KEY)");
  db.prepare("INSERT INTO other_challenges VALUES ('as99')").run();
  expect(voteApplied()).toBe(false);
  STUDY_TASKS.filter((t) => t !== "sample_vote").slice(0, 1).forEach((t) => addRow(t, 100));
  expect(shadowVisit(db, "s1").find((i) => i.taskId !== "sample_vote")?.v1AppliedCheck).toBe(false);
  db.exec("CREATE TABLE study_challenges (assessment_id TEXT PRIMARY KEY)");
  expect(voteApplied()).toBe(false);
  db.prepare("INSERT INTO study_challenges VALUES ('other')").run();
  expect(voteApplied()).toBe(false);
  db.prepare("INSERT INTO study_challenges VALUES ('as99')").run();
  expect(voteApplied()).toBe(true);
});
it("returns empty without evaluating after consent withdrawal", () => {
  addRow("sample_vote", 1);
  db.prepare("UPDATE study_sessions SET consent_active = 0 WHERE study_session_id = 's1'").run();
  expect(shadowVisit(db, "s1")).toEqual([]);
  expect(mocks.requireShadow).toHaveBeenCalledTimes(1);
  expect(mocks.evidence).not.toHaveBeenCalled();
  expect(mocks.evaluate).not.toHaveBeenCalled();
});
