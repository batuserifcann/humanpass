import { recommend } from "@/lib/risk/v2/decision";
import type { FrozenEvidence } from "@/lib/risk/v2/evidence";
import { LAB_POLICY, type Policy } from "@/lib/risk/v2/policy";
import { deriveSignals } from "./signals";
import { scoreGroups } from "./score";
import { applyHistory, historyEffect, type PastTask } from "./history";

export function evaluateV2(
  evidence: FrozenEvidence,
  order: number,
  past: readonly PastTask[] = [],
  policy: Policy = LAB_POLICY,
) {
  const { facts, values } = deriveSignals(evidence);
  const base = scoreGroups(evidence.boundary.taskId, facts, values, policy);
  const { boundary } = evidence;
  const effect = historyEffect(
    {
      studySessionId: boundary.studySessionId,
      operationId: boundary.operationId,
      taskId: boundary.taskId,
      assessedAtMs: boundary.assessedAtMs,
      order,
    },
    past,
    policy.historyCap,
  );

  const baseScore = base.score;
  const baseBand = base.band;
  const proposedDelta = effect.delta;
  const adjusted =
    baseScore === null
      ? null
      : applyHistory(baseScore, proposedDelta, policy.lowBelow, policy.highAt);
  const score = baseScore !== null && adjusted === null ? baseScore : adjusted;
  const appliedDelta =
    baseScore !== null && score !== null ? score - baseScore : 0;
  const state = base.state;
  const band =
    adjusted === null
      ? baseBand
      : adjusted < policy.lowBelow
        ? "low"
        : adjusted >= policy.highAt
          ? "high"
          : "medium";
  const reasonCode =
    state === "insufficient" && boundary.loss !== null
      ? "boundary_loss"
      : base.reason;

  return {
    state,
    score,
    band,
    baseScore,
    baseBand,
    history: {
      count: effect.count,
      positive: effect.positive,
      negative: effect.negative,
      proposedDelta,
      appliedDelta,
    },
    reason: reasonCode,
    explanation: base.reason,
    recommendation: recommend(boundary.taskId, state, band, base.corroborated),
    policyVersion: policy.version,
    corroborated: base.corroborated,
    flagged: base.flagged,
    contributions: base.contributions,
    excluded: base.excluded,
    loss: boundary.loss,
  };
}
