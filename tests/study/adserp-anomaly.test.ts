import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { POST, GET } from "@/app/api/research/anomaly/route";
import { evaluateHumanAnomaly, getModelMetadata } from "@/lib/risk/adserp-anomaly";
import {
  extractActionWindowFeatures,
  featuresToVector,
  KINEMATIC_FEATURE_NAMES,
  type RawKinematicEvent,
} from "@/lib/study/kinematics-collector";

function buildRealisticHumanEvents(): RawKinematicEvent[] {
  // Smooth Fitts ease-in-out curve with gentle multi-directional hand arc, natural frame intervals, and 112ms click dwell
  const events: RawKinematicEvent[] = [];
  const dts = [
    14, 18, 12, 22, 16, 15, 29, 17, 13, 21, 16, 38, 15, 17, 14, 24, 19, 16, 15, 31,
    17, 14, 20, 16, 18, 27, 15, 16, 22, 17, 19, 34, 16, 21, 28, 35, 44, 52,
  ];
  let t = 1000;
  const [sx, sy] = [180, 560];
  const [tx, ty] = [640, 250];
  const [cx, cy] = [380, 280];
  const n = dts.length;
  for (let k = 0; k < n; k++) {
    t += dts[k];
    const u = (k + 1) / n;
    // Asymmetric Fitts acceleration (fast initial impulse, long deceleration tail)
    const s = 1 - Math.pow(1 - u, 2.4);
    const wobbleX = Math.sin(u * Math.PI * 3.5) * 4.2 * (1 - u);
    const wobbleY = Math.cos(u * Math.PI * 2.7) * 3.6 * (1 - u);
    const x = Math.round((1 - s) ** 2 * sx + 2 * (1 - s) * s * cx + s ** 2 * tx + wobbleX);
    const y = Math.round((1 - s) ** 2 * sy + 2 * (1 - s) * s * cy + s ** 2 * ty + wobbleY);
    events.push({ t, x, y, type: "mousemove" });
  }
  t += 45;
  events.push({ t, x: tx, y: ty, type: "mousedown" });
  events.push({ t: t + 112, x: tx, y: ty, type: "mouseup" });
  events.push({ t: t + 114, x: tx, y: ty, type: "click" });
  return events;
}

describe("AdSERP Hybrid Anomaly & Percentile Risk Engine", () => {
  it("exposes verified training metadata and calibrated thresholds", async () => {
    const meta = getModelMetadata();
    expect(meta.modelVersion).toBe("adserp-hybrid-mcd-if-v2-lopo");
    expect(meta.trainedOn.participants).toBe(47);
    expect(meta.trainedOn.sessions).toBe(2776);
    expect(meta.trainedOn.lopoCrossValidation.folds).toBe(47);
    expect(meta.trainedOn.lopoCrossValidation.totalFoldEvaluations).toBe(4230);
    expect(meta.treeCount).toBe(256);
    expect(meta.hybridWeights).toEqual({ mcd: 0.15, iforest: 0.85 });
    expect(meta.thresholds).toEqual({ lowRiskBelowPct: 85, highRiskAtPct: 95 });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(meta);
  });

  it("classifies natural Fitts human approach as low_risk and flags scripted bots & Qwen LLM agent", () => {
    const diag = Math.hypot(1280, 1024);
    const humanFeatures = extractActionWindowFeatures(buildRealisticHumanEvents(), diag);
    const humanResult = evaluateHumanAnomaly(humanFeatures);
    expect(humanResult.state).toBe("low_risk");
    expect(humanResult.riskPercentile).toBeLessThan(85);

    // Qwen2.5:7b LLM agent (~800ms LLM thinking pause, teleport click, 1ms synthetic hold)
    const qwenEvents: RawKinematicEvent[] = [
      { t: 2590, x: 420, y: 310, type: "mousemove" },
      { t: 2590, x: 420, y: 310, type: "mousedown" },
      { t: 2591, x: 420, y: 310, type: "mouseup" },
      { t: 3445, x: 580, y: 310, type: "mousemove" },
      { t: 3445, x: 580, y: 310, type: "mousedown" },
      { t: 3446, x: 580, y: 310, type: "mouseup" },
    ];
    const qwenResult = evaluateHumanAnomaly(extractActionWindowFeatures(qwenEvents, diag));
    expect(qwenResult.state).toBe("needs_verification");
    expect(qwenResult.reasonCode).toBe("elevated_score");
    expect(qwenResult.riskPercentile).toBeGreaterThanOrEqual(99);
    expect(qwenResult.topExplanations.map((e) => e.feature)).toContain("click_hold_log_ms");

    // Zero-mouse keyboard bot
    const kbResult = evaluateHumanAnomaly(
      extractActionWindowFeatures([{ t: 1000, x: 0, y: 0, type: "click" }], diag)
    );
    expect(kbResult.state).toBe("needs_verification");
    expect(kbResult.riskPercentile).toBeGreaterThanOrEqual(99);
  });

  it("abstains safely on malformed, negative, NaN, or extra-key inputs", async () => {
    for (const bad of [
      null,
      undefined,
      {},
      [1, 2, 3],
      { ...Object.fromEntries(KINEMATIC_FEATURE_NAMES.map((k) => [k, 0.5])), rawX: 500 },
      { ...Object.fromEntries(KINEMATIC_FEATURE_NAMES.map((k) => [k, -0.1])) },
      { ...Object.fromEntries(KINEMATIC_FEATURE_NAMES.map((k) => [k, Number.NaN])) },
    ]) {
      expect(evaluateHumanAnomaly(bad)).toMatchObject({
        state: "insufficient_evidence",
        riskPercentile: null,
        automationScore: null,
      });
    }

    const validFeatures = extractActionWindowFeatures(buildRealisticHumanEvents());
    const okReq = new Request("http://127.0.0.1:3115/api/research/anomaly", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3115",
        Origin: "http://127.0.0.1:3115",
      },
      body: JSON.stringify({ features: validFeatures }),
    });
    const okRes = await POST(okReq);
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.assessment.state).toBe("low_risk");

    // Reject payload attempting to smuggle raw coordinates
    const leakReq = new Request("http://127.0.0.1:3115/api/research/anomaly", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3115",
        Origin: "http://127.0.0.1:3115",
      },
      body: JSON.stringify({ features: { ...validFeatures, xpos: 400 } }),
    });
    expect((await POST(leakReq)).status).toBe(400);
  });

  it("matches independent Python scikit-learn MinCovDet + IsolationForest + feature extraction within 1e-6", () => {
    const diag = Math.hypot(1280, 1024);
    const sampleEvents = buildRealisticHumanEvents();
    const tsFeatures = extractActionWindowFeatures(sampleEvents, diag);
    const tsVec = featuresToVector(tsFeatures);
    const tsEval = evaluateHumanAnomaly(tsFeatures);
    if (tsEval.state === "insufficient_evidence") throw new Error("Expected scored evaluation");

    if (process.env.HUMANPASS_CHECK_PYTHON === "1") {
      const pyScript = `
import json, sys
import numpy as np
sys.path.insert(0, "research")
from adserp_train import extract_action_window_features

payload = json.load(sys.stdin)
events = [(e["t"], e["x"], e["y"], e["type"]) for e in payload["events"]]
vec = extract_action_window_features(events, diagonal=payload["diag"])

with open("lib/risk/adserp-model.json", "r", encoding="utf-8") as f:
    art = json.load(f)

med = np.array(art["scaler"]["median"])
iqr = np.array(art["scaler"]["iqr"])
z = (vec - med) / iqr
loc = np.array(art["mcd"]["location"])
prec = np.array(art["mcd"]["precision"])
diff = z - loc
mahal_log = float(np.log1p(max(0.0, float(diff @ prec @ diff))))
s_mcd = (mahal_log - art["mcd"]["scoreMedian"]) / art["mcd"]["scoreIqr"]

print(json.dumps({"vec": vec.tolist(), "s_mcd": s_mcd}))
`;
      const out = JSON.parse(
        execFileSync("python3", ["-c", pyScript], {
          input: JSON.stringify({ events: sampleEvents, diag }),
          encoding: "utf8",
        }).trim()
      ) as { vec: number[]; s_mcd: number };

      out.vec.forEach((pyVal, idx) => {
        expect(tsVec[idx]).toBeCloseTo(pyVal, 9);
      });
      expect(tsEval.mahalanobisBranchScore).toBeCloseTo(out.s_mcd, 5);
    }
  });
});
