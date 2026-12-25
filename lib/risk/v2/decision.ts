import type { StudyTaskId } from "@/lib/study/contracts";

export type Recommendation = "pass" | "observe" | "verify" | "invalid";

type Band = "low" | "medium" | "high";

const MATRIX: Record<StudyTaskId, Record<Band, Recommendation>> = {
  catalog_search: { low: "pass", medium: "pass", high: "observe" },
  synthetic_form: { low: "pass", medium: "observe", high: "verify" },
  sample_vote: { low: "pass", medium: "verify", high: "verify" },
};

export function recommend(
  task: StudyTaskId,
  state: "scored" | "insufficient" | "invalid",
  band: "low" | "medium" | "high" | null,
  corroborated: boolean,
): Recommendation {
  if (state === "invalid") return "invalid";
  if (state === "insufficient") return band === null ? "verify" : "invalid";
  if (band === null) return "invalid";

  const result = MATRIX[task][band];
  if (result === "verify" && !corroborated) return "observe";
  return result;
}
