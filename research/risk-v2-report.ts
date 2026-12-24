import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { STUDY_TASKS } from "@/lib/study/contracts";
import { snapshotVisit, type SnapshotItem } from "@/research/risk-v2-snapshot";
import type { riskPlan } from "@/research/risk-v2-plan";

type Dict = Record<string, number>;
type Errs = { missing: number; partial: number; invalid: number; unmatched: number; order: number; incompleteHistory: number; versionMismatch: number; loss: number };
type Group = {
  expected: number; started: number; completed: number; failed: number; invalid: number; insufficient: number;
  v1Required: number; v1Applied: number; v2Pass: number; v2Observe: number; v2Verify: number; uncertain: number;
  reasons: Dict; recommendedMethods: Dict; bands: Dict; differences: { required: number; applied: number; requiredVsApplied: number };
};
function isRec(v: unknown): v is Record<string, unknown> { return typeof v === "object" && v !== null && !Array.isArray(v); }
function bump(d: Dict, k: string): void { d[k] = (d[k] ?? 0) + 1; }
function ordered(o: Dict): Dict { return Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k] ?? 0])); }
function blank(): Group {
  return { expected: 0, started: 0, completed: 0, failed: 0, invalid: 0, insufficient: 0, v1Required: 0, v1Applied: 0, v2Pass: 0, v2Observe: 0, v2Verify: 0, uncertain: 0, reasons: {}, recommendedMethods: {}, bands: {}, differences: { required: 0, applied: 0, requiredVsApplied: 0 } };
}
const ensure = (o: Record<string, Group>, k: string): Group => (o[k] ??= blank());
function finalize(g: Group) {
  return { ...g, notRun: Math.max(0, g.expected - g.started), reasons: ordered(g.reasons), recommendedMethods: ordered(g.recommendedMethods), bands: ordered(g.bands) };
}
function hasTable(db: DatabaseSync, t: string): boolean {
  return isRec(db.prepare("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?").get(t));
}
function apply(g: Group, it: SnapshotItem, done: boolean, failed: boolean): void {
  g.started++; g.invalid += it.status === "invalid" ? 1 : 0; g.insufficient += it.v2?.state === "insufficient" ? 1 : 0;
  g.v1Required += it.v1RequiresCheck ? 1 : 0; g.v1Applied += it.v1AppliedCheck ? 1 : 0; g.uncertain += it.historyIncomplete ? 1 : 0;
  g.completed += done ? 1 : 0; g.failed += failed ? 1 : 0;
  const r = it.v2?.recommendation;
  if (r === "pass") g.v2Pass++; else if (r === "observe") g.v2Observe++; else if (r === "verify") g.v2Verify++;
  if (it.v2) bump(g.bands, String(it.v2.band ?? "none"));
  if (it.v2 && it.v1RequiresCheck !== null && (r === "verify") !== it.v1RequiresCheck) g.differences.required++;
  if (it.v2 && it.v1AppliedCheck !== null && (r === "verify") !== it.v1AppliedCheck) g.differences.applied++;
  if (it.v1RequiresCheck !== null && it.v1AppliedCheck !== null && it.v1RequiresCheck !== it.v1AppliedCheck) g.differences.requiredVsApplied++;
  if (it.method) bump(g.recommendedMethods, String(it.method));
  if (it.v2) bump(g.reasons, it.v2.reason);
  if (it.error) bump(g.reasons, it.error);
}
export function riskReport(db: DatabaseSync, dir: string, plan: ReturnType<typeof riskPlan>, capture: boolean) {
  const ec: Errs = { missing: 0, partial: 0, invalid: 0, unmatched: 0, order: 0, incompleteHistory: 0, versionMismatch: 0, loss: 0 };
  const byTask: Record<string, Group> = {}, byProfile: Record<string, Group> = {}, byDevice: Record<string, Group> = {};
  for (const t of STUDY_TASKS) ensure(byTask, t).expected = plan.expectedVisits;
  for (const v of plan.visits) {
    ensure(byProfile, v.profile).expected += STUDY_TASKS.length;
    ensure(byDevice, v.device).expected += STUDY_TASKS.length;
  }
  const sub = (t: string, c: string) => hasTable(db, t) ? `(SELECT COUNT(*) FROM ${t} t WHERE t.assessment_id = d.assessment_id${c})` : "0";
  const mathStmt = db.prepare(`SELECT ${sub("study_challenges", " AND t.outcome = 'passed'")} AS passed, ${sub("study_grants", " AND t.consumed_at_ms IS NOT NULL")} AS consumed, ${sub("study_grants", "")} AS grants, ${sub("study_vote_commits_v1", "")} AS vote FROM study_decisions_v1 d WHERE d.study_session_id = ? ORDER BY d.rowid`);
  const sessStmt = db.prepare("SELECT study_session_id, consent_active FROM study_sessions WHERE study_session_id = ? AND consent_active = 1");
  const activeStmt = db.prepare("SELECT COUNT(*) AS n FROM study_sessions WHERE consent_active = 1");
  const seen = new Set<string>();
  const math = { passed: 0, grants: 0, grantsConsumed: 0, votes: 0, voteSuccess: 0 };
  const allBands: Dict = {};
  let decisions = 0, matched = 0, uncertain = false;
  for (const v of plan.visits) {
    let rawFile: unknown = null;
    try { rawFile = JSON.parse(readFileSync(join(dir, v.file), "utf8")) as unknown; } catch { rawFile = null; }
    if (!isRec(rawFile)) { ec.missing++; continue; }
    const sid = typeof rawFile.studySessionId === "string" ? rawFile.studySessionId : "";
    if (!sid) { ec.invalid++; continue; }
    if (v.profile.startsWith("base-") ? rawFile.source !== "rehearsal" : rawFile.source !== undefined) ec.versionMismatch++;
    if (rawFile.version !== undefined && rawFile.version !== plan.version) ec.versionMismatch++;
    const isBase = v.profile.startsWith("base-");
    if ((isBase ? rawFile.status === "completed" : rawFile.completed === true) !== true) ec.partial++;
    const metaOk = isBase
      ? rawFile.controllerGroupId === v.profile.slice(5) && rawFile.seed === v.timing && v.file === `${v.profile.slice(5)}-${String(rawFile.seed)}.json` && rawFile.taskVersion === 1 && rawFile.costUSD === 0 && rawFile.origin === "scripted_bot"
      : rawFile.profile === v.profile && typeof rawFile.repeat === "number" && v.file === `extra-${String(rawFile.profile)}-${String(rawFile.repeat)}.json`;
    if (!metaOk) ec.invalid++;
    const srow: unknown = sessStmt.get(sid);
    if (seen.has(sid) || !isRec(srow)) { ec.loss++; continue; }
    seen.add(sid);
    const items = snapshotVisit(db, sid, plan.source, capture);
    if (items.length !== 3) ec.partial++;
    const mraw: unknown = mathStmt.all(sid);
    const mrows = (Array.isArray(mraw) ? mraw : []).map((r) => { const o = isRec(r) ? r : {}; return { passed: Number(o.passed ?? 0), consumed: Number(o.consumed ?? 0), grants: Number(o.grants ?? 0), vote: Number(o.vote ?? 0) }; });
    if (mrows.length !== items.length) ec.loss++;
    decisions += items.length;
    let expectedIndex = 0;
    for (const [i, it] of items.entries()) {
      const m = mrows[i] ?? { passed: 0, consumed: 0, grants: 0, vote: 0 };
      math.passed += m.passed; math.grants += m.grants; math.grantsConsumed += m.consumed; math.votes += m.vote;
      const applied = Number(it.v1AppliedCheck);
      const mathOk = m.passed === applied && m.consumed === applied && m.grants === applied && m.vote === Number(it.taskId === "sample_vote") && (it.taskId !== "sample_vote" || it.v1AppliedCheck === it.v1RequiresCheck);
      const done = it.status === "ok" && mathOk;
      const failed = it.status === "ok" && !done;
      if (it.taskId === "sample_vote" && done) math.voteSuccess++;
      const ti = it.taskId === null ? -1 : STUDY_TASKS.indexOf(it.taskId);
      if (ti !== expectedIndex) ec.order++;
      if (it.taskId !== null) expectedIndex = ti + 1;
      if (!it.matched) ec.unmatched++; else matched++;
      if (it.status !== "ok" || it.error === "invalid_snapshot" || it.error === "invalid_evidence") ec.invalid++;
      if (it.error === "missing_snapshot") ec.missing++;
      if (it.error === "source_mismatch") ec.versionMismatch++;
      if (failed) ec.partial++;
      if (!it.v2?.reason) ec.missing++;
      if (it.v2 && String(it.v2.state) === "invalid") ec.invalid++;
      if (it.error === "loss") ec.loss++;
      if (it.v2 && String(it.v2.policyVersion) !== String(plan.version)) ec.versionMismatch++;
      if (it.historyIncomplete || it.error === "history_uncertain") { ec.incompleteHistory++; uncertain = true; }
      if (it.v2 && it.status === "ok") bump(allBands, String(it.v2.band ?? "none"));
      apply(ensure(byProfile, v.profile), it, done, failed);
      apply(ensure(byDevice, v.device), it, done, failed);
      if (it.taskId !== null) apply(ensure(byTask, it.taskId), it, done, failed);
    }
  }
  if (plan.visits.length !== plan.expectedVisits || seen.size !== plan.expectedVisits) ec.loss += Math.max(1, Math.abs(plan.expectedVisits - seen.size));
  const activeRow: unknown = activeStmt.get();
  if ((isRec(activeRow) ? Number(activeRow.n ?? 0) : -1) !== plan.expectedVisits || seen.size !== plan.expectedVisits) ec.partial++;
  if (decisions !== plan.expectedTasks) ec.loss += Math.abs(plan.expectedTasks - decisions);
  const mapGroups = (o: Record<string, Group>) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, finalize(ensure(o, k))]));
  return {
    source: plan.source, version: plan.version, visits: seen.size, decisions, matched,
    errors: Object.values(ec).reduce((a, b) => a + b, 0),
    expectedVisits: plan.expectedVisits, expectedTasks: plan.expectedTasks, uniqueActiveSessions: seen.size,
    uncertain, errorCounts: ec, v1Math: math, findingsByBand: ordered(allBands),
    byTask: mapGroups(byTask), byProfile: mapGroups(byProfile), byDevice: mapGroups(byDevice),
  };
}
