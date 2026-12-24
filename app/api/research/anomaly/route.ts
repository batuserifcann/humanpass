import {
  evaluateHumanAnomaly,
  getModelMetadata,
  isKinematicFeatures,
  isModalitySummary,
} from "@/lib/risk/adserp-anomaly";
import { hasKeys, isObject } from "@/lib/study/fields";
import { checkOrigin, readBody, reply } from "@/lib/server/research-http";
import { StudyError } from "@/lib/server/research-operations";

export async function GET() {
  return reply(getModelMetadata());
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const body = await readBody(request, 4096);
    if (!isObject(body)) return reply({ error: "INVALID_KINEMATIC_FEATURES" }, 400);
    const modality = "modality" in body ? body.modality : undefined;
    const allowedKeys = "modality" in body ? ["features", "modality"] : ["features"];
    if (!hasKeys(body, allowedKeys) || !isKinematicFeatures(body.features)) {
      return reply({ error: "INVALID_KINEMATIC_FEATURES" }, 400);
    }
    if (modality !== undefined && !isModalitySummary(modality)) {
      return reply({ error: "INVALID_MODALITY_SUMMARY" }, 400);
    }
    const assessment = evaluateHumanAnomaly(body.features, modality);
    return reply({ assessment });
  } catch (error) {
    if (error instanceof StudyError) return reply({ error: error.message }, error.status);
    return reply({ error: "ANOMALY_ENGINE_UNAVAILABLE" }, 503);
  }
}
