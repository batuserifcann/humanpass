"""
AdSERP Hybrid Behavioral Anomaly & Percentile Risk Model Trainer (HumanPass).
Loads reproducible Nested Leave-One-Person-Out Cross-Validation metrics dynamically from
research/adserp-evaluation-summary.json (computing them via adserp_evaluate.py if absent,
with zero hardcoded benchmark constants) and exports the full float64 JSON artifact
(256-tree IsolationForest + MinCovDet Robust Mahalanobis + 1001-point ECDF grid)
for <1ms TypeScript inference with 1e-9 Python scikit-learn parity across all components.
"""
import json
from pathlib import Path
import numpy as np
from sklearn.covariance import MinCovDet
from sklearn.ensemble import IsolationForest
from sklearn.ensemble._iforest import _average_path_length

from adserp_evaluate import (
    DEFAULT_DIAGONAL,
    FEATURE_NAMES,
    OUT_SUMMARY_JSON,
    RAW_DIR,
    WINDOW_MS,
    evaluate_all,
    extract_action_window_features,
    parse_adserp_events,
)

REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = REPO_ROOT / "lib" / "risk" / "adserp-model.json"

MCD_SUPPORT_FRACTION = 0.85
IF_N_ESTIMATORS = 256
IF_MAX_SAMPLES = 256
MCD_WEIGHT_ALPHA = 0.15
IFOREST_WEIGHT = 0.85

FEATURE_LABELS_TR = {
    "window_move_density": "Son 2,5 sn fare hareket yoğunluğu",
    "approach_density_1s": "Son 1 sn hedefe yaklaşma yoğunluğu",
    "path_efficiency": "Yörünge doğrusallık ve kavis oranı",
    "speed_cv": "Hızlanma-yavaşlama değişkenliği (CV)",
    "deceleration_ratio": "Hedefe yaklaşırken frenleme oranı",
    "angle_entropy": "Açısal mikro-sapma çeşitliliği (entropi)",
    "dt_cv": "Hareket örnekleme aralığı doğallığı (CV)",
    "click_hold_log_ms": "Fare tuşuna basılı tutma süresi (dwell)",
}


def export_iforest_trees(iso: IsolationForest):
    trees = []
    for est, feats in zip(iso.estimators_, iso.estimators_features_):
        t = est.tree_
        mapped_feat = [int(feats[f]) if f >= 0 else -1 for f in t.feature.tolist()]
        # Full IEEE-754 float64 thresholds (no rounding) for exact 1e-9+ parity with scikit-learn
        trees.append({
            "f": mapped_feat,
            "t": [float(v) if mapped_feat[idx] >= 0 else 0.0 for idx, v in enumerate(t.threshold.tolist())],
            "l": [int(v) for v in t.children_left.tolist()],
            "r": [int(v) for v in t.children_right.tolist()],
            "n": [int(v) for v in t.n_node_samples.tolist()],
        })
    return trees


def load_or_compute_evaluation_summary():
    if OUT_SUMMARY_JSON.exists():
        return json.loads(OUT_SUMMARY_JSON.read_text(encoding="utf-8"))
    return evaluate_all()


def train_and_export():
    csv_files = sorted(RAW_DIR.rglob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"No AdSERP CSV files found under {RAW_DIR}")

    eval_summary = load_or_compute_evaluation_summary()

    unique_pids = sorted({fp.stem.split("-")[0] for fp in csv_files})
    X_list = []
    for fp in csv_files:
        events, diag = parse_adserp_events(fp)
        X_list.append(extract_action_window_features(events, diagonal=diag))

    X_all = np.vstack(X_list)

    med = np.median(X_all, axis=0)
    q25 = np.percentile(X_all, 25, axis=0)
    q75 = np.percentile(X_all, 75, axis=0)
    iqr = np.maximum(q75 - q25, 1e-3)

    Z_all = (X_all - med) / iqr

    mcd = MinCovDet(support_fraction=MCD_SUPPORT_FRACTION, random_state=42).fit(Z_all)
    mahal_all = np.log1p(mcd.mahalanobis(Z_all))

    iso = IsolationForest(
        n_estimators=IF_N_ESTIMATORS,
        max_samples=IF_MAX_SAMPLES,
        random_state=42,
    ).fit(Z_all)
    iso_all = -iso.score_samples(Z_all)

    m_med = float(np.median(mahal_all))
    m_iqr = float(max(np.percentile(mahal_all, 75) - np.percentile(mahal_all, 25), 1e-4))
    i_med = float(np.median(iso_all))
    i_iqr = float(max(np.percentile(iso_all, 75) - np.percentile(iso_all, 25), 1e-4))

    s_m = (mahal_all - m_med) / m_iqr
    s_i = (iso_all - i_med) / i_iqr
    s_hybrid = MCD_WEIGHT_ALPHA * s_m + IFOREST_WEIGHT * s_i
    ecdf_grid = np.percentile(s_hybrid, np.linspace(0.0, 100.0, 1001))

    trees_exported = export_iforest_trees(iso)

    # Verify exported JSON representation matches native scikit-learn Cython score_samples & mahalanobis (< 1e-12)
    z32_all = Z_all.astype(np.float32)
    c_max = float(_average_path_length(np.array([int(iso.max_samples_)]))[0])
    json_if_scores = np.zeros(len(Z_all), dtype=np.float64)
    for row_idx in range(len(Z_all)):
        x_row = z32_all[row_idx]
        d_sum = 0.0
        for tr in trees_exported:
            node = 0
            depth = 0
            while tr["f"][node] >= 0:
                node = tr["l"][node] if x_row[tr["f"][node]] <= tr["t"][node] else tr["r"][node]
                depth += 1
            n_leaf = tr["n"][node]
            d_sum += depth + (float(_average_path_length(np.array([n_leaf]))[0]) if n_leaf > 1 else 0.0)
        json_if_scores[row_idx] = 2.0 ** (-(d_sum / (len(trees_exported) * c_max)))

    diff_z = Z_all - np.array(mcd.location_, dtype=np.float64)
    quad_all = np.maximum(0.0, np.sum((diff_z @ np.array(mcd.precision_, dtype=np.float64)) * diff_z, axis=1))
    json_mahal_all = np.log1p(quad_all)

    max_if_err = float(np.max(np.abs(json_if_scores - iso_all)))
    max_mcd_err = float(np.max(np.abs(json_mahal_all - mahal_all)))
    if max_if_err > 1e-12 or max_mcd_err > 1e-12:
        raise RuntimeError(f"Export parity failure: max_if_err={max_if_err}, max_mcd_err={max_mcd_err}")

    artifact = {
        "modelVersion": "adserp-hybrid-mcd-if-v2-lopo",
        "featureVersion": "kinematics-2500ms-v1",
        "windowMs": WINDOW_MS,
        "defaultDiagonal": DEFAULT_DIAGONAL,
        "hybridWeights": {
            "mcd": MCD_WEIGHT_ALPHA,
            "iforest": IFOREST_WEIGHT,
        },
        "trainedOn": {
            "dataset": "AdSERP (SIGIR 2025, CC-BY-4.0, Zenodo 15236546)",
            "participants": len(unique_pids),
            "sessions": int(len(X_all)),
            "sklearnExportParityMaxAbsError": {
                "isolationForest": max_if_err,
                "mahalanobisLog": max_mcd_err,
            },
            "nestedLopoValidation": {
                "methodology": eval_summary["methodology"],
                "gridSpace": eval_summary["gridSpace"],
                "modalSelectedConfig": eval_summary["modalSelectedConfig"],
                "unseenRealHumans": eval_summary["nestedOutOfFoldResults"]["unseenRealHumans"],
                "rocAucSummary": eval_summary["nestedOutOfFoldResults"]["rocAucSummary"],
            },
        },
        "featureNames": FEATURE_NAMES,
        "featureLabelsTR": FEATURE_LABELS_TR,
        "humanReference": {
            "median": [round(float(v), 6) for v in med.tolist()],
            "q25": [round(float(v), 6) for v in q25.tolist()],
            "q75": [round(float(v), 6) for v in q75.tolist()],
        },
        "scaler": {
            "median": [float(v) for v in med.tolist()],
            "iqr": [float(v) for v in iqr.tolist()],
        },
        "mcd": {
            "location": [float(v) for v in mcd.location_.tolist()],
            "precision": [[float(x) for x in row] for row in mcd.precision_.tolist()],
            "diagStd": [float(v) for v in np.sqrt(np.maximum(np.diag(mcd.covariance_), 1e-6)).tolist()],
            "scoreMedian": m_med,
            "scoreIqr": m_iqr,
        },
        "iforest": {
            "maxSamples": int(iso.max_samples_),
            "scoreMedian": i_med,
            "scoreIqr": i_iqr,
            "trees": trees_exported,
        },
        "ecdfGrid1001": [float(v) for v in ecdf_grid.tolist()],
        "thresholds": {
            "lowRiskBelowPct": 85.0,
            "highRiskAtPct": 95.0,
        },
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(artifact, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Exported unrounded float64 256-tree hybrid model to {OUT_JSON} ({OUT_JSON.stat().st_size} bytes)")


if __name__ == "__main__":
    train_and_export()
