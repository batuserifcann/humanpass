import type { EvidenceWindow, StudyAssessment } from "@/lib/study/contracts";

// P09/P11 supply summaries for a single operation after checking batch integrity.
// The order also defines the input vector of the P12 logistic export.
export const FEATURE_NAMES = ["durationMs", "requestCount", "duplicateCount", "failedCount"] as const;
export const FEATURE_VERSION = "study-v1";
export type Features = Record<(typeof FEATURE_NAMES)[number], number | null>;
export type Evidence = {
  featureVersion: typeof FEATURE_VERSION;
  evidenceWindow: EvidenceWindow;
  lastReceivedAtMs: number | null;
  integrity: "ok" | "invalid";
  features: Features;
};

export type AssessmentContext = {
  studySessionId: string;
  operationId: string;
  assessmentId: string;
  assessedAtMs: number;
};

export type RiskPolicy = {
  version: string;
  lowBelow: number;
  verifyAt: number;
} & ({ mode: "rules-v1" } | { mode: "logistic"; model: LogisticModel });

export type LogisticModel = {
  version: string;
  featureVersion: typeof FEATURE_VERSION;
  featureNames: typeof FEATURE_NAMES;
  mean: number[];
  scale: number[];
  weights: number[];
  intercept: number;
};

export type RiskAssessment = StudyAssessment & { policyVersion: string | null };
