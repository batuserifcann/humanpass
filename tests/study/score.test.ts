import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { loadPolicy } from "@/lib/risk/model";
import { assess } from "@/lib/risk/score";
import { FEATURE_NAMES, type Evidence } from "@/lib/risk/types";

const context = { studySessionId: "s1", operationId: "o1", assessmentId: "a1", assessedAtMs: 12_000 };
const input: Evidence = {
  integrity: "ok", featureVersion: "study-v1", lastReceivedAtMs: 12_000,
  evidenceWindow: { browserSeq: { first: 1, last: 5 }, serverSeq: { first: 1, last: 4 } },
  features: { durationMs: 1000, requestCount: 4, failedCount: 0, duplicateCount: 0 },
};
const config = { version: "fixture", mode: "rules-v1", lowBelow: 0.3, verifyAt: 0.6 };
const policy = loadPolicy(JSON.stringify(config));
const model = {
  version: "synthetic", featureVersion: "study-v1", featureNames: FEATURE_NAMES,
  mean: [500, 2, 0, 0], scale: [125, 2, 1, 1], weights: [-0.3, 0.2, 0.1, 0.6], intercept: 0.4,
};
const logistic = (changes = {}) => loadPolicy(JSON.stringify({
  ...config, mode: "logistic", model: { ...model, ...changes },
}));

describe("P13 assessment", () => {
  it.each([
    [1000, "low_risk", "low_score"], [500, "needs_verification", "ambiguous_score"],
    [0, "needs_verification", "elevated_score"],
  ])("uses explicit thresholds for %i ms", (durationMs, state, reason) => {
    const result = assess(context, { ...input, features: { ...input.features, durationMs } }, policy);
    expect(result).toMatchObject({ ...context, state, reasonCodes: [reason], policyVersion: "fixture",
      featureVersion: "study-v1", modelVersion: "rules-v1", evidenceWindow: input.evidenceWindow });
  });

  it.each([
    undefined, { ...input, integrity: "invalid" }, { ...input, lastReceivedAtMs: 12_001 },
    { ...input, evidenceWindow: { browserSeq: null, serverSeq: null } },
    { ...input, features: { ...input.features, participantCode: "forbidden" } },
    { ...input, features: { ...input.features, durationMs: NaN } },
    { ...input, features: { ...input.features, requestCount: 5 } },
    { ...input, features: { ...input.features, failedCount: 4, duplicateCount: 1 } },
    { ...input, features: { ...input.features, failedCount: 3 } },
    { ...input, features: { ...input.features, durationMs: null } },
    { ...input, features: { ...input.features, requestCount: null } },
  ])("abstains for missing, contradictory or invalid inputs %#", (item) => {
    expect(assess(context, item, policy)).toMatchObject({ state: "insufficient_evidence", automationScore: null });
  });

  it("keeps absent estimates null without implicit rules fallback", () => {
    for (const bad of [
      loadPolicy(undefined), loadPolicy("{"), loadPolicy(JSON.stringify({ ...config, verifyAt: 0.1 })),
      logistic({ scale: [1, 1, 0, 1] }), logistic({ weights: [1] }), logistic({ weights: [null, 0, 1, 2] }),
      logistic({ featureNames: [...FEATURE_NAMES].reverse() }), logistic({ featureVersion: "other" }),
    ]) {
      expect(bad).toBeNull();
      expect(assess(context, input, bad)).toMatchObject({
        state: "insufficient_evidence", reasonCodes: ["model_unavailable"], automationScore: null,
      });
    }
  });

  it("matches an independent Python logistic reference within 1e-6 on synthetic exports", () => {
    const cases = [input.features, { ...input.features, durationMs: 100, duplicateCount: 1, failedCount: 1 }];
    // Keep the Node-only test command portable. The integration run also reevaluates
    // the Python reference from the synthetic export.
    const reference = [0.35434369377420455, 0.9055096310498407];
    if (process.env.HUMANPASS_CHECK_PYTHON === "1") {
      const python = execFileSync("python3", ["-c", `
import json, math, sys
m, cases = json.load(sys.stdin)
for row in cases:
    z = m['intercept'] + sum((row[key] - mu) / scale * w for key, mu, scale, w in
        zip(m['featureNames'],m['mean'],m['scale'],m['weights']))
    print(1 / (1 + math.exp(-z)))
`], { input: JSON.stringify([model, cases]), encoding: "utf8" }).trim().split("\n");
      expect(python).toHaveLength(reference.length);
      python.forEach((value, i) => expect(Number(value)).toBeCloseTo(reference[i], 12));
    }
    cases.forEach((features, i) => {
      const result = assess(context, { ...input, features }, logistic());
      expect(result.modelVersion).toBe("synthetic");
      expect(result.automationScore).toBeCloseTo(reference[i], 6);
    });
  });
});
