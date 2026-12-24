import rawArtifact from "./adserp-model.json";
import { hasKeys, isObject } from "@/lib/study/fields";
import {
  KINEMATIC_FEATURE_NAMES,
  KINEMATIC_FEATURE_VERSION,
  type InputModality,
  type KinematicFeatureName,
  type KinematicFeatures,
  type ModalitySummary,
} from "@/lib/study/kinematics-collector";

// Exact numpy.euler_gamma float64 constant for 1e-12 parity with sklearn.ensemble._iforest
const EULER_GAMMA = 0.5772156649015328606;

export type FeatureDeviation = {
  feature: KinematicFeatureName;
  labelTR: string;
  observed: number;
  humanMedian: number;
  humanQ25: number;
  humanQ75: number;
  zScore: number;
  direction: "low" | "high" | "normal";
  summaryTR: string;
};

export type HybridAnomalyResult =
  | {
      state: "low_risk" | "needs_verification";
      reasonCode: "low_score" | "ambiguous_score" | "elevated_score";
      modality: "mouse";
      riskPercentile: number;
      automationScore: number;
      /** Exact unrounded float64 scores for 1e-9 Python scikit-learn parity verification. */
      hybridScore: number;
      mahalanobisBranchScore: number;
      isolationForestBranchScore: number;
      rawIsolationForestScore: number;
      rawMahalanobisLog: number;
      modelVersion: string;
      featureVersion: typeof KINEMATIC_FEATURE_VERSION;
      thresholds: { lowRiskBelowPct: number; highRiskAtPct: number };
      topExplanations: readonly FeatureDeviation[];
      allFeatures: readonly FeatureDeviation[];
    }
  | {
      state: "insufficient_evidence";
      reasonCode: "invalid_evidence" | "non_mouse_modality" | "insufficient_pointer_samples";
      modality: InputModality | null;
      riskPercentile: null;
      automationScore: null;
      modelVersion: string;
      featureVersion: null;
      topExplanations: readonly [];
    };

/** Exact match for sklearn.ensemble._iforest._average_path_length. */
export function averagePathLength(nSamplesLeaf: number): number {
  if (nSamplesLeaf <= 1) return 0;
  if (nSamplesLeaf === 2) return 1;
  return 2 * (Math.log(nSamplesLeaf - 1) + EULER_GAMMA) - (2 * (nSamplesLeaf - 1)) / nSamplesLeaf;
}

function mahalanobisSquared(z: readonly number[]): number {
  const loc = rawArtifact.mcd.location;
  const prec = rawArtifact.mcd.precision;
  const diff = z.map((val, i) => val - loc[i]);
  let quad = 0;
  for (let i = 0; i < diff.length; i++) {
    let rowSum = 0;
    const row = prec[i];
    for (let j = 0; j < diff.length; j++) {
      rowSum += row[j] * diff[j];
    }
    quad += diff[i] * rowSum;
  }
  return Math.max(0, quad);
}

function isolationForestScore(z: readonly number[]): number {
  const trees = rawArtifact.iforest.trees;
  let depthSum = 0;
  for (let tIdx = 0; tIdx < trees.length; tIdx++) {
    const tree = trees[tIdx];
    let node = 0;
    let depth = 0;
    while (tree.f[node] >= 0) {
      // sklearn DecisionTreeRegressor casts input features X to float32 (DTYPE = np.float32)
      const featVal = Math.fround(z[tree.f[node]]);
      node = featVal <= tree.t[node] ? tree.l[node] : tree.r[node];
      depth += 1;
    }
    depthSum += depth + averagePathLength(tree.n[node]);
  }
  const denom = trees.length * averagePathLength(rawArtifact.iforest.maxSamples);
  return Math.pow(2, -(depthSum / denom));
}

function scoreToPercentile(hybridScore: number): number {
  const grid = rawArtifact.ecdfGrid1001;
  let lo = 0;
  let hi = grid.length;
  // Matches numpy.searchsorted(grid, score, side="right") / 10.0
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (hybridScore < grid[mid]) hi = mid;
    else lo = mid + 1;
  }
  return Math.min(100, Math.max(0, lo / 10));
}

function describeDeviation(
  feature: KinematicFeatureName,
  labelTR: string,
  zScore: number
): { direction: "low" | "high" | "normal"; summaryTR: string } {
  if (Math.abs(zScore) < 1.5) {
    return { direction: "normal", summaryTR: `${labelTR} doğal insan aralığında.` };
  }
  const low = zScore < 0;
  const explanations: Record<KinematicFeatureName, { low: string; high: string }> = {
    window_move_density: {
      low: "Tıklama öncesi 2,5 sn pencerede yeterli fare yörüngesi yok (ışınlanma / DOM tıklaması).",
      high: "Tıklama öncesi olağandışı yüksek örnek yoğunluğu.",
    },
    approach_density_1s: {
      low: "Son 1 saniyede hedefe doğal yaklaşma hareketi görülmedi.",
      high: "Son 1 saniyede insan üstü hareket frekansı.",
    },
    path_efficiency: {
      low: "Yörünge aşırı dolambaçlı veya hareketsiz.",
      high: "Yörünge insan eline göre cetvel gibi aşırı düz.",
    },
    speed_cv: {
      low: "Hız değişimi çok düşük (sabit/mekanik hız profili).",
      high: "Hız değişiminde ani sıçrama tespit edildi.",
    },
    deceleration_ratio: {
      low: "Hedefe yaklaşırken olağandışı sert duruş veya sıfır yaklaşma.",
      high: "Hedefe yaklaşırken insanlara özgü frenleme (yavaşlama) yapılmadı.",
    },
    angle_entropy: {
      low: "İnsan kas sistemine özgü açısal mikro-sapma çeşitliliği eksik.",
      high: "Yapay/rastgele yüksek frekanslı açı gürültüsü.",
    },
    dt_cv: {
      low: "Olay zaman aralıkları sabit zamanlayıcı (timer) gibi aşırı düzenli.",
      high: "Olay zaman aralıklarında olağandışı kesinti.",
    },
    click_hold_log_ms: {
      low: "Fare tuşuna basılı tutma süresi (85–135 ms insan aralığı) yok; anlık sentetik tıklama.",
      high: "Fare tuşuna normalden çok uzun basılı tutuldu.",
    },
  };
  return {
    direction: low ? "low" : "high",
    summaryTR: low ? explanations[feature].low : explanations[feature].high,
  };
}

export function isKinematicFeatures(input: unknown): input is KinematicFeatures {
  if (!isObject(input) || !hasKeys(input, [...KINEMATIC_FEATURE_NAMES])) return false;
  return KINEMATIC_FEATURE_NAMES.every((k) => {
    const v = input[k];
    return typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100;
  });
}

export function isModalitySummary(input: unknown): input is ModalitySummary {
  if (
    !isObject(input) ||
    !hasKeys(input, [
      "primaryModality",
      "mouseMoveCount",
      "mousePressCount",
      "touchPressCount",
      "penPressCount",
      "keyboardActionCount",
    ])
  )
    return false;
  if (!["mouse", "touch", "pen", "keyboard_only", "none"].includes(String(input.primaryModality)))
    return false;
  return [
    input.mouseMoveCount,
    input.mousePressCount,
    input.touchPressCount,
    input.penPressCount,
    input.keyboardActionCount,
  ].every((n) => typeof n === "number" && Number.isSafeInteger(n) && n >= 0);
}

/**
 * Evaluates 8 mouse kinematic features against the AdSERP human reference distribution.
 * When `modality` is supplied:
 *  - Touch, pen, or pure keyboard accessibility users (`primaryModality !== "mouse"`) abstain cleanly
 *    with `state: "insufficient_evidence", reasonCode: "non_mouse_modality"` so HumanPass V2 can route
 *    scoring to touch/keystroke signals without false-flagging non-mouse humans.
 */
export function evaluateHumanAnomaly(
  input: unknown,
  modality?: unknown
): HybridAnomalyResult {
  if (modality !== undefined) {
    if (!isModalitySummary(modality)) {
      return {
        state: "insufficient_evidence",
        reasonCode: "invalid_evidence",
        modality: null,
        riskPercentile: null,
        automationScore: null,
        modelVersion: rawArtifact.modelVersion,
        featureVersion: null,
        topExplanations: [],
      };
    }
    if (
      modality.primaryModality === "touch" ||
      modality.primaryModality === "pen" ||
      modality.primaryModality === "keyboard_only"
    ) {
      return {
        state: "insufficient_evidence",
        reasonCode: "non_mouse_modality",
        modality: modality.primaryModality,
        riskPercentile: null,
        automationScore: null,
        modelVersion: rawArtifact.modelVersion,
        featureVersion: null,
        topExplanations: [],
      };
    }
    if (modality.primaryModality === "none") {
      return {
        state: "insufficient_evidence",
        reasonCode: "insufficient_pointer_samples",
        modality: "none",
        riskPercentile: null,
        automationScore: null,
        modelVersion: rawArtifact.modelVersion,
        featureVersion: null,
        topExplanations: [],
      };
    }
  }

  let vec: number[] | null = null;
  if (Array.isArray(input) && input.length === KINEMATIC_FEATURE_NAMES.length) {
    if (input.every((v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 100)) {
      vec = input as number[];
    }
  } else if (isKinematicFeatures(input)) {
    vec = KINEMATIC_FEATURE_NAMES.map((k) => input[k]);
  }

  if (!vec) {
    return {
      state: "insufficient_evidence",
      reasonCode: "invalid_evidence",
      modality: null,
      riskPercentile: null,
      automationScore: null,
      modelVersion: rawArtifact.modelVersion,
      featureVersion: null,
      topExplanations: [],
    };
  }

  const z = vec.map((v, i) => (v - rawArtifact.scaler.median[i]) / rawArtifact.scaler.iqr[i]);
  const mahalLog = Math.log1p(mahalanobisSquared(z));
  const ifScore = isolationForestScore(z);

  const sMcd = (mahalLog - rawArtifact.mcd.scoreMedian) / rawArtifact.mcd.scoreIqr;
  const sIf = (ifScore - rawArtifact.iforest.scoreMedian) / rawArtifact.iforest.scoreIqr;
  const wMcd = rawArtifact.hybridWeights.mcd;
  const wIf = rawArtifact.hybridWeights.iforest;
  const hybridScore = wMcd * sMcd + wIf * sIf;

  const riskPercentile = scoreToPercentile(hybridScore);
  const automationScore = riskPercentile / 100;
  const { lowRiskBelowPct, highRiskAtPct } = rawArtifact.thresholds;

  const allFeatures: FeatureDeviation[] = KINEMATIC_FEATURE_NAMES.map((feature, i) => {
    const labelTR = rawArtifact.featureLabelsTR[feature];
    const zFeat = (z[i] - rawArtifact.mcd.location[i]) / rawArtifact.mcd.diagStd[i];
    const { direction, summaryTR } = describeDeviation(feature, labelTR, zFeat);
    return {
      feature,
      labelTR,
      observed: Number(vec![i].toFixed(4)),
      humanMedian: rawArtifact.humanReference.median[i],
      humanQ25: rawArtifact.humanReference.q25[i],
      humanQ75: rawArtifact.humanReference.q75[i],
      zScore: Number(zFeat.toFixed(2)),
      direction,
      summaryTR,
    };
  });

  const topExplanations = [...allFeatures]
    .sort((a, b) => Math.abs(b.zScore) - Math.abs(a.zScore))
    .slice(0, 3);

  const state = riskPercentile < lowRiskBelowPct ? "low_risk" : "needs_verification";
  const reasonCode =
    riskPercentile < lowRiskBelowPct
      ? "low_score"
      : riskPercentile >= highRiskAtPct
        ? "elevated_score"
        : "ambiguous_score";

  return {
    state,
    reasonCode,
    modality: "mouse",
    riskPercentile,
    automationScore,
    hybridScore,
    mahalanobisBranchScore: sMcd,
    isolationForestBranchScore: sIf,
    rawIsolationForestScore: ifScore,
    rawMahalanobisLog: mahalLog,
    modelVersion: rawArtifact.modelVersion,
    featureVersion: KINEMATIC_FEATURE_VERSION,
    thresholds: rawArtifact.thresholds,
    topExplanations,
    allFeatures,
  };
}

export function getModelMetadata() {
  return {
    modelVersion: rawArtifact.modelVersion,
    featureVersion: rawArtifact.featureVersion,
    windowMs: rawArtifact.windowMs,
    hybridWeights: rawArtifact.hybridWeights,
    trainedOn: rawArtifact.trainedOn,
    thresholds: rawArtifact.thresholds,
    treeCount: rawArtifact.iforest.trees.length,
  };
}
