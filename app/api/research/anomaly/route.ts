import { evaluateHumanAnomaly, getModelMetadata, isKinematicFeatures } from "@/lib/risk/adserp-anomaly";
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
    if (!isObject(body) || !hasKeys(body, ["features"]) || !isKinematicFeatures(body.features)) {
      return reply({ error: "INVALID_KINEMATIC_FEATURES" }, 400);
    }
    const assessment = evaluateHumanAnomaly(body.features);
    return reply({ assessment });
  } catch (error) {
    if (error instanceof StudyError) return reply({ error: error.message }, error.status);
    return reply({ error: "ANOMALY_ENGINE_UNAVAILABLE" }, 503);
  }
}
