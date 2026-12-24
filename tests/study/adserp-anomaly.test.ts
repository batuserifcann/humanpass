import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { POST, GET } from "@/app/api/research/anomaly/route";
import { evaluateHumanAnomaly, getModelMetadata } from "@/lib/risk/adserp-anomaly";
import {
  extractActionWindowFeatures,
  extractKinematicSnapshot,
  featuresToVector,
  KINEMATIC_FEATURE_NAMES,
  type RawKinematicEvent,
} from "@/lib/study/kinematics-collector";

function buildRealisticHumanEvents(): RawKinematicEvent[] {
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
    const s = 1 - Math.pow(1 - u, 2.4);
    const wobbleX = Math.sin(u * Math.PI * 3.5) * 4.2 * (1 - u);
    const wobbleY = Math.cos(u * Math.PI * 2.7) * 3.6 * (1 - u);
    const x = Math.round((1 - s) ** 2 * sx + 2 * (1 - s) * s * cx + s ** 2 * tx + wobbleX);
    const y = Math.round((1 - s) ** 2 * sy + 2 * (1 - s) * s * cy + s ** 2 * ty + wobbleY);
    events.push({ t, x, y, type: "mousemove", pointerType: "mouse" });
  }
  t += 45;
  events.push({ t, x: tx, y: ty, type: "mousedown", pointerType: "mouse" });
  events.push({ t: t + 112, x: tx, y: ty, type: "mouseup", pointerType: "mouse" });
  events.push({ t: t + 114, x: tx, y: ty, type: "click", detail: 1 });
  return events;
}

function buildBezierBotEvents(): RawKinematicEvent[] {
  const ev: RawKinematicEvent[] = [];
  let t = 1000;
  let [sx, sy] = [100, 100];
  for (const [tx, ty] of [
    [420, 310],
    [580, 310],
    [490, 440],
  ] as [number, number][]) {
    const [cx, cy] = [(sx + tx) / 2 + 90, (sy + ty) / 2 - 70];
    for (let k = 1; k <= 30; k++) {
      const u = k / 30;
      const bx = (1 - u) ** 2 * sx + 2 * (1 - u) * u * cx + u ** 2 * tx;
      const by = (1 - u) ** 2 * sy + 2 * (1 - u) * u * cy + u ** 2 * ty;
      ev.push({ t, x: bx, y: by, type: "mousemove", pointerType: "mouse" });
      t += 16;
    }
    ev.push(
      { t, x: tx, y: ty, type: "mousedown", pointerType: "mouse" },
      { t: t + 100, x: tx, y: ty, type: "mouseup", pointerType: "mouse" }
    );
    [sx, sy] = [tx, ty];
    t += 250;
  }
  return ev;
}

describe("AdSERP Hybrid Anomaly & Percentile Risk Engine", () => {
  it("exposes dynamically derived Nested LOPO-CV metadata and calibrated thresholds", async () => {
    const meta = getModelMetadata();
    expect(meta.modelVersion).toBe("adserp-hybrid-mcd-if-v2-lopo");
    expect(meta.trainedOn.participants).toBe(47);
    expect(meta.trainedOn.sessions).toBe(2776);
    expect(meta.trainedOn.nestedLopoValidation.gridSpace.outerFolds).toBe(47);
    expect(meta.trainedOn.nestedLopoValidation.gridSpace.outerFoldEvaluations).toBe(4230);
    expect(meta.trainedOn.nestedLopoValidation.gridSpace.innerFoldEvaluations).toBe(21150);
    expect(meta.treeCount).toBe(256);
    expect(meta.hybridWeights).toEqual({ mcd: 0.15, iforest: 0.85 });
    expect(meta.thresholds).toEqual({ lowRiskBelowPct: 85, highRiskAtPct: 95 });

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(meta);
  });

  it("scores empirical live Qwen2.5:7b captures separately from synthetic fixtures and abstains on touch/keyboard", () => {
    const diag = Math.hypot(1280, 1024);
    const humanSnap = extractKinematicSnapshot(buildRealisticHumanEvents(), diag);
    const humanResult = evaluateHumanAnomaly(humanSnap.features, humanSnap.modality);
    expect(humanResult.state).toBe("low_risk");
    expect(humanResult.riskPercentile).toBeLessThan(85);

    // 1. Empirical live Chromium captures (research/live-kinematics-evidence.json)
    const liveEvidence = JSON.parse(readFileSync("research/live-kinematics-evidence.json", "utf8")) as {
      runs: {
        actorType: string;
        controller: string;
        completed: boolean;
        verifiedModelCalls: number;
        windows: {
          scope: string;
          features: Record<string, number>;
          modality: Parameters<typeof evaluateHumanAnomaly>[1];
        }[];
      }[];
    };
    const liveQwenRuns = liveEvidence.runs.filter((r) => r.actorType === "ai_agent" && r.controller === "agent");
    expect(liveQwenRuns).toHaveLength(2);
    for (const run of liveQwenRuns) {
      expect(run.completed).toBe(true);
      expect(run.verifiedModelCalls).toBe(10);
      for (const win of run.windows) {
        const res = evaluateHumanAnomaly(win.features, win.modality);
        expect(res.state).toBe("needs_verification");
        expect(res.reasonCode).toBe("elevated_score");
        expect(res.riskPercentile).toBeGreaterThanOrEqual(99);
      }
    }

    // 2. Touch and pure keyboard accessibility users abstain cleanly (non_mouse_modality -> V2 handoff)
    const touchSnap = extractKinematicSnapshot(
      [
        { t: 1000, x: 320, y: 400, type: "mousedown", pointerType: "touch" },
        { t: 1090, x: 320, y: 400, type: "mouseup", pointerType: "touch" },
      ],
      diag
    );
    expect(evaluateHumanAnomaly(touchSnap.features, touchSnap.modality)).toMatchObject({
      state: "insufficient_evidence",
      reasonCode: "non_mouse_modality",
      modality: "touch",
      riskPercentile: null,
    });

    const kbSnap = extractKinematicSnapshot(
      [
        { t: 900, x: 0, y: 0, type: "keydown" },
        { t: 1000, x: 0, y: 0, type: "click", detail: 0 },
      ],
      diag
    );
    expect(evaluateHumanAnomaly(kbSnap.features, kbSnap.modality)).toMatchObject({
      state: "insufficient_evidence",
      reasonCode: "non_mouse_modality",
      modality: "keyboard_only",
      riskPercentile: null,
    });
  });

  it("abstains safely on malformed, negative, NaN, or coordinate-smuggling inputs", async () => {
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

    const snap = extractKinematicSnapshot(buildRealisticHumanEvents());
    const okReq = new Request("http://127.0.0.1:3115/api/research/anomaly", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3115",
        Origin: "http://127.0.0.1:3115",
      },
      body: JSON.stringify(snap),
    });
    const okRes = await POST(okReq);
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).assessment.state).toBe("low_risk");

    const leakReq = new Request("http://127.0.0.1:3115/api/research/anomaly", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Host: "127.0.0.1:3115",
        Origin: "http://127.0.0.1:3115",
      },
      body: JSON.stringify({ features: { ...snap.features, xpos: 400 } }),
    });
    expect((await POST(leakReq)).status).toBe(400);
  });

  it("matches Python scikit-learn across all 8 features, MinCovDet, 256-tree IsolationForest, hybridScore, and final percentile within 1e-9", () => {
    const diag = Math.hypot(1280, 1024);
    const cases: RawKinematicEvent[][] = [
      buildRealisticHumanEvents(),
      buildBezierBotEvents(),
      [
        { t: 2590, x: 420, y: 310, type: "mousemove" },
        { t: 2590, x: 420, y: 310, type: "mousedown" },
        { t: 2591, x: 420, y: 310, type: "mouseup" },
      ],
    ];

    const tsResults = cases.map((ev) => {
      const f = extractActionWindowFeatures(ev, diag);
      const res = evaluateHumanAnomaly(f);
      if (res.state === "insufficient_evidence") throw new Error("Expected scored evaluation");
      return { vec: featuresToVector(f), res };
    });

    if (process.env.HUMANPASS_CHECK_PYTHON === "1") {
      const pyScript = `
import json, sys
import numpy as np
sys.path.insert(0, "research")
from adserp_evaluate import extract_action_window_features
from sklearn.ensemble._iforest import _average_path_length

payload = json.load(sys.stdin)
with open("lib/risk/adserp-model.json", "r", encoding="utf-8") as f:
    art = json.load(f)

assert art["trainedOn"]["sklearnExportParityMaxAbsError"]["isolationForest"] <= 1e-12
assert art["trainedOn"]["sklearnExportParityMaxAbsError"]["mahalanobisLog"] <= 1e-12

med = np.array(art["scaler"]["median"], dtype=np.float64)
iqr = np.array(art["scaler"]["iqr"], dtype=np.float64)
loc = np.array(art["mcd"]["location"], dtype=np.float64)
prec = np.array(art["mcd"]["precision"], dtype=np.float64)
ecdf = np.array(art["ecdfGrid1001"], dtype=np.float64)
trees = art["iforest"]["trees"]
max_samples = art["iforest"]["maxSamples"]
c_max = float(_average_path_length(np.array([max_samples]))[0])

outputs = []
for ev_list in payload["cases"]:
    events = [(e["t"], e["x"], e["y"], e["type"]) for e in ev_list]
    vec = extract_action_window_features(events, diagonal=payload["diag"])
    z = (vec - med) / iqr
    diff = z - loc
    mahal_log = float(np.log1p(max(0.0, float(diff @ prec @ diff))))
    s_mcd = (mahal_log - art["mcd"]["scoreMedian"]) / art["mcd"]["scoreIqr"]

    z32 = z.astype(np.float32)
    depth_sum = 0.0
    for tr in trees:
        node = 0
        depth = 0
        while tr["f"][node] >= 0:
            node = tr["l"][node] if z32[tr["f"][node]] <= tr["t"][node] else tr["r"][node]
            depth += 1
        n_leaf = tr["n"][node]
        c_leaf = float(_average_path_length(np.array([n_leaf]))[0]) if n_leaf > 1 else 0.0
        depth_sum += depth + c_leaf
    raw_if = float(2.0 ** (-(depth_sum / (len(trees) * c_max))))
    s_if = (raw_if - art["iforest"]["scoreMedian"]) / art["iforest"]["scoreIqr"]

    w_m = art["hybridWeights"]["mcd"]
    w_i = art["hybridWeights"]["iforest"]
    hyb = w_m * s_mcd + w_i * s_if
    pct = float(np.clip(np.searchsorted(ecdf, hyb, side="right") / 10.0, 0.0, 100.0))
    outputs.append({
        "vec": vec.tolist(),
        "mahal_log": mahal_log,
        "s_mcd": s_mcd,
        "raw_if": raw_if,
        "s_if": s_if,
        "hybrid": hyb,
        "pct": pct,
        "auto": pct / 100.0,
    })

print(json.dumps(outputs))
`;
      const pyOutputs = JSON.parse(
        execFileSync("python3", ["-c", pyScript], {
          input: JSON.stringify({ cases, diag }),
          encoding: "utf8",
        }).trim()
      ) as {
        vec: number[];
        mahal_log: number;
        s_mcd: number;
        raw_if: number;
        s_if: number;
        hybrid: number;
        pct: number;
        auto: number;
      }[];

      pyOutputs.forEach((py, cIdx) => {
        const { vec, res } = tsResults[cIdx];
        py.vec.forEach((pyVal, fIdx) => {
          expect(vec[fIdx]).toBeCloseTo(pyVal, 9);
        });
        expect(res.rawMahalanobisLog).toBeCloseTo(py.mahal_log, 9);
        expect(res.mahalanobisBranchScore).toBeCloseTo(py.s_mcd, 9);
        expect(res.rawIsolationForestScore).toBeCloseTo(py.raw_if, 9);
        expect(res.isolationForestBranchScore).toBeCloseTo(py.s_if, 9);
        expect(res.hybridScore).toBeCloseTo(py.hybrid, 9);
        expect(res.riskPercentile).toBeCloseTo(py.pct, 9);
        expect(res.automationScore).toBeCloseTo(py.auto, 9);
      });
    }
  }, 25_000);
});
