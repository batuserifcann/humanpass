import { readFileSync } from "node:fs";
import { loadPolicy } from "@/lib/risk/model";
import { assess } from "@/lib/risk/score";
import { FEATURE_VERSION } from "@/lib/risk/types";

const [policy, rows] = JSON.parse(readFileSync(0, "utf8"));
const parsed = loadPolicy(JSON.stringify(policy));
if (!parsed) throw new Error("Invalid policy");
const result = rows.map(([durationMs, requestCount, duplicateCount, failedCount]: number[]) => {
  const decision = assess(
    { studySessionId: "parity", operationId: "check", assessmentId: "test", assessedAtMs: 1 },
    {
      featureVersion: FEATURE_VERSION,
      integrity: "ok",
      lastReceivedAtMs: 1,
      evidenceWindow: { browserSeq: { first: 1, last: 2 }, serverSeq: { first: 1, last: requestCount } },
      features: { durationMs, requestCount, duplicateCount, failedCount },
    },
    parsed
  );
  if (decision.automationScore === null) throw new Error("Unexpected abstention");
  return decision.automationScore;
});
console.log(JSON.stringify(result));
