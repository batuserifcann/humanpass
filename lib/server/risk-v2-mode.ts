import { enabled } from "@/lib/server/measurement-store";

const RUN_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export function riskMode(): "v1" | "shadow" | "independent" | "blocked" {
  const mode = process.env.HUMANPASS_RISK_MODE ?? "v1";
  if (mode === "v1") return "v1";
  if (mode !== "shadow") return "blocked";

  const run = process.env.HUMANPASS_RESEARCH_RUN ?? "";
  if (
    !enabled() ||
    process.env.HUMANPASS_STUDY_PHASE !== "rehearsal" ||
    !RUN_ID_PATTERN.test(run) ||
    !process.env.HUMANPASS_STUDY_DB
  ) {
    return "blocked";
  }
  return "shadow";
}

export function requireShadow(): void {
  if (riskMode() !== "shadow") {
    throw new Error("shadow risk mode is required");
  }
}
