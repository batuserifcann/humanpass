import { loadPolicy } from "@/lib/risk/model";

// Process liveness only. A probe must never create a study database or session.
export function GET() {
  const configured = Boolean(
    process.env.HUMANPASS_STUDY_DB &&
    (process.env.HUMANPASS_STUDY_PHASE ?? "rehearsal") === "rehearsal" &&
    loadPolicy(process.env.HUMANPASS_RISK_POLICY)
  );
  return Response.json(
    { ok: true, app: { ready: true }, study: { configured } },
    { headers: { "Cache-Control": "no-store" } }
  );
}
