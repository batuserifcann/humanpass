import type { StudyTaskId } from "@/lib/study/contracts";
import type { QualityReason } from "@/lib/study/measurement-summary";
import { evaluateQuality, GROUPS, type Facts, type Group, type GroupFact } from "./quality";
import { parsePolicy, ruleValue } from "./policy";

type Policy = NonNullable<ReturnType<typeof parsePolicy>>;

export type ScoreState = "scored" | "insufficient" | "invalid";
export type ScoreBand = "low" | "medium" | "high";
export type ScoreExclusion = QualityReason | "dependent" | "invalid" | "disabled";

export type ScoreContribution = {
  group: Group;
  value: number;
  weight: number;
  signal: number;
  share: number;
};

export type ScoreResult = {
  state: ScoreState;
  score: number | null;
  band: ScoreBand | null;
  version: string | null;
  reason: string;
  flagged: Group[];
  corroborated: boolean;
  contributions: readonly ScoreContribution[];
  excluded: Readonly<Partial<Record<Group, ScoreExclusion>>>;
};

type Candidate = {
  group: Group;
  value: number;
  weight: number;
  signal: number;
};

function orderedExcluded(
  source: Partial<Record<Group, ScoreExclusion>>,
): Readonly<Partial<Record<Group, ScoreExclusion>>> {
  const ordered: Partial<Record<Group, ScoreExclusion>> = {};
  for (const group of GROUPS) {
    const reason = source[group];
    if (reason !== undefined) ordered[group] = reason;
  }
  return ordered;
}

function emptyResult(
  state: "insufficient" | "invalid",
  version: string | null,
  reason: string,
  excluded: Partial<Record<Group, ScoreExclusion>>,
): ScoreResult {
  return {
    state,
    score: null,
    band: null,
    version,
    reason,
    flagged: [],
    corroborated: false,
    contributions: [],
    excluded: orderedExcluded(excluded),
  };
}

function invalidResult(
  policy: Policy,
  reason: string,
  excluded: Partial<Record<Group, ScoreExclusion>>,
): ScoreResult {
  const complete: Partial<Record<Group, ScoreExclusion>> = { ...excluded };
  for (const group of GROUPS) {
    if (complete[group] === undefined) {
      complete[group] = policy.rules[group] === null ? "disabled" : "invalid";
    }
  }
  return emptyResult("invalid", policy.version, reason, complete);
}

function qualityFacts(facts: Facts | null, policy: Policy): Facts | null {
  if (facts === null) return null;
  const copy: Record<Group, GroupFact> = { ...facts };
  const neutral: GroupFact = { status: "missing", n: 0, source: "" };
  for (const group of GROUPS) {
    if (policy.rules[group] === null) copy[group] = neutral;
  }
  return copy;
}

function bandFor(score: number, policy: Policy): ScoreBand {
  if (score >= policy.highAt) return "high";
  if (score >= policy.lowBelow) return "medium";
  return "low";
}

export function scoreGroups(
  task: StudyTaskId,
  facts: Facts | null,
  values: Readonly<Record<Group, number | null>>,
  rawPolicy: unknown,
  integrity: "ok" | "invalid" = "ok",
): ScoreResult {
  const policy = parsePolicy(rawPolicy);
  if (policy === null) {
    const excluded: Partial<Record<Group, ScoreExclusion>> = {};
    for (const group of GROUPS) excluded[group] = "invalid";
    return emptyResult("invalid", null, "invalid_policy", excluded);
  }

  const quality = evaluateQuality(task, qualityFacts(facts, policy), integrity);
  const excluded: Partial<Record<Group, ScoreExclusion>> = {};

  for (const group of GROUPS) {
    const reason = quality.excluded[group];
    if (reason !== undefined) excluded[group] = reason;
    if (policy.rules[group] === null) excluded[group] = "disabled";
  }

  if (quality.state === "invalid") {
    return invalidResult(
      policy,
      integrity === "invalid" ? "invalid_integrity" : "invalid_facts",
      excluded,
    );
  }

  const candidates: Candidate[] = [];
  let missingValues = 0;

  for (const group of quality.used) {
    const rule = policy.rules[group];
    if (rule === null) {
      excluded[group] = "disabled";
      continue;
    }

    const value = values[group];
    if (value === null || value === undefined) {
      excluded[group] = "missing";
      missingValues += 1;
      continue;
    }

    if (!Number.isFinite(value)) {
      excluded[group] = "invalid";
      return invalidResult(policy, "invalid_value", excluded);
    }

    if (!Number.isFinite(rule.weight) || rule.weight <= 0) {
      return invalidResult(policy, "invalid_policy", excluded);
    }

    const signal = ruleValue(rule, value);
    if (signal === null || !Number.isFinite(signal)) {
      return invalidResult(policy, "invalid_policy", excluded);
    }

    candidates.push({
      group,
      value,
      weight: rule.weight,
      signal,
    });
  }

  if (candidates.length < 2) {
    const reason =
      facts === null
        ? "missing_facts"
        : missingValues > 0
          ? "missing_values"
          : "insufficient_groups";
    return emptyResult("insufficient", policy.version, reason, excluded);
  }

  let totalWeight = 0;
  for (const candidate of candidates) totalWeight += candidate.weight;
  if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
    return invalidResult(policy, "invalid_policy", excluded);
  }

  const contributions: ScoreContribution[] = [];
  const flagged: Group[] = [];
  let score = 0;

  for (const candidate of candidates) {
    const normalized = candidate.weight / totalWeight;
    const share = normalized * candidate.signal;
    score += share;
    contributions.push({
      group: candidate.group,
      value: candidate.value,
      weight: candidate.weight,
      signal: candidate.signal,
      share,
    });
    if (candidate.signal >= policy.flagAt) flagged.push(candidate.group);
  }

  return {
    state: "scored",
    score,
    band: bandFor(score, policy),
    version: policy.version,
    reason: flagged.length === 1 ? "single_finding" : "scored",
    flagged,
    corroborated: flagged.length >= 2,
    contributions,
    excluded: orderedExcluded(excluded),
  };
}
