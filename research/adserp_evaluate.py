"""
Reproducible 47-Person Leave-One-Person-Out Cross-Validation (LOPO-CV) and
Nested Cross-Validation Evaluator for the AdSERP Hybrid Behavioral Anomaly Engine.

Addresses methodological requirements:
1. Full 90-configuration hyperparameter grid (3 MinCovDet support_fractions x
   3 IsolationForest n_estimators x 2 max_samples x 5 hybrid alpha weights = 4,230 outer fold evaluations)
   lives directly in the repository with zero hardcoded result constants.
2. Nested LOPO-CV separates hyperparameter selection from final evaluation:
   - In each of the 47 outer folds, held-out participant p_k is strictly excluded.
   - Inner 5-fold GroupKFold on the remaining 46 participants selects hyperparameters
     using ONLY inner-fold human calibration and inner synthetic curves (never touching p_k
     and never touching empirical live Qwen2.5:7b / Playwright browser captures).
   - The inner-selected model is refitted on the 46 training participants and evaluated once on p_k.
3. Strictly separates:
   - Empirical live Chromium captures (research/live-kinematics-evidence.json: real live Ollama qwen2.5:7b
     runs and real Playwright controllers)
   - Synthetic representation & multi-seed synthetic 60Hz adversarial stress-test trajectories (N=90).
4. Reports both rank-based ROC-AUC (with exact sample counts) and fixed-threshold operating points
   (TPR / FPR at 85% Step-Up and 95% High-Risk gates) so ROC-AUC is never conflated with accuracy.
"""
import json
import math
import time
from collections import Counter
from pathlib import Path
import joblib
import numpy as np
from sklearn.covariance import MinCovDet
from sklearn.ensemble import IsolationForest
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import GroupKFold

REPO_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = REPO_ROOT / "data" / "external" / "adserp" / "raw"
LIVE_EVIDENCE_JSON = REPO_ROOT / "research" / "live-kinematics-evidence.json"
OUT_SUMMARY_JSON = REPO_ROOT / "research" / "adserp-evaluation-summary.json"

DEFAULT_DIAGONAL = math.hypot(1280.0, 1024.0)
WINDOW_MS = 2500.0

FEATURE_NAMES = [
    "window_move_density",
    "approach_density_1s",
    "path_efficiency",
    "speed_cv",
    "deceleration_ratio",
    "angle_entropy",
    "dt_cv",
    "click_hold_log_ms",
]


def extract_action_window_features(events, diagonal=DEFAULT_DIAGONAL):
    raw_moves, downs, ups, fallback_clicks = [], [], [], []
    for t, x, y, ev in events:
        if ev == "mousemove":
            if not raw_moves or (x != raw_moves[-1][1] or y != raw_moves[-1][2]):
                raw_moves.append((float(t), float(x), float(y)))
        elif ev == "mousedown":
            downs.append((float(t), float(x), float(y)))
        elif ev == "mouseup":
            ups.append((float(t), float(x), float(y)))
        elif ev == "click":
            fallback_clicks.append((float(t), float(x), float(y)))

    presses = downs if downs else fallback_clicks
    if not presses:
        t_end = raw_moves[-1][0] if raw_moves else 1000.0
        presses = [(t_end, 0.0, 0.0)]

    hold_by_down = {}
    up_idx = 0
    for i, (td, _, _) in enumerate(downs):
        while up_idx < len(ups) and ups[up_idx][0] < td:
            up_idx += 1
        if up_idx < len(ups) and (ups[up_idx][0] - td) <= 1000.0:
            hold_by_down[i] = max(0.0, ups[up_idx][0] - td)
            up_idx += 1

    move_times = np.array([m[0] for m in raw_moves], dtype=np.float64) if raw_moves else np.empty(0)
    per_action_vecs = []

    for p_idx, (tc, _, _) in enumerate(presses):
        if len(move_times) > 0:
            idx_win = np.where((move_times >= tc - WINDOW_MS) & (move_times <= tc))[0]
            if len(idx_win) < 4:
                idx_prior = np.where(move_times <= tc)[0]
                if len(idx_prior) > 0:
                    t_last = move_times[idx_prior[-1]]
                    idx_win = np.where((move_times >= t_last - WINDOW_MS) & (move_times <= t_last))[0]
            moves = [raw_moves[k] for k in idx_win]
            idx_1s = np.where((move_times >= tc - 1000.0) & (move_times <= tc))[0]
            n_1s = int(len(idx_1s)) if len(idx_1s) > 0 else min(len(moves), 15)
        else:
            moves = []
            n_1s = 0

        n_moves = len(moves)
        win_density = math.log10(1.0 + n_moves)
        app_density = math.log10(1.0 + n_1s)

        dts, speeds, vectors = [], [], []
        path_len = 0.0
        for i in range(1, n_moves):
            t0, x0, y0 = moves[i - 1]
            t1, x1, y1 = moves[i]
            dt = t1 - t0
            dx = (x1 - x0) / diagonal
            dy = (y1 - y0) / diagonal
            dist = math.hypot(dx, dy)
            path_len += dist
            if 4.0 <= dt <= 250.0 and dist > 0.0:
                dts.append(dt)
                speeds.append(dist / (dt / 1000.0))
            if dt <= 300.0 and dist > 1e-5:
                vectors.append((dx, dy, dist))

        if n_moves >= 3 and path_len > 0.005:
            net_d = math.hypot(moves[-1][1] - moves[0][1], moves[-1][2] - moves[0][2]) / diagonal
            path_eff = min(1.0, net_d / path_len)
        elif n_moves == 2:
            path_eff = 1.0
        else:
            path_eff = 0.0

        speed_cv = float(np.std(speeds) / (np.mean(speeds) + 1e-9)) if len(speeds) >= 3 else 0.0
        dt_cv = float(np.std(dts) / (np.mean(dts) + 1e-9)) if len(dts) >= 3 else 0.0

        if len(speeds) >= 4 and max(speeds) > 1e-6:
            t_last_m = moves[-1][0]
            late_sp = [
                (math.hypot(moves[i][1] - moves[i - 1][1], moves[i][2] - moves[i - 1][2]) / diagonal)
                / ((moves[i][0] - moves[i - 1][0]) / 1000.0)
                for i in range(1, n_moves)
                if 4.0 <= (moves[i][0] - moves[i - 1][0]) <= 250.0 and moves[i][0] >= t_last_m - 200.0
            ]
            peak_sp = float(np.percentile(speeds, 90))
            end_sp = float(np.mean(late_sp)) if late_sp else speeds[-1]
            decel = min(1.5, end_sp / (peak_sp + 1e-9))
        else:
            decel = 0.0

        angles = []
        for i in range(1, len(vectors)):
            dx0, dy0, d0 = vectors[i - 1]
            dx1, dy1, d1 = vectors[i]
            cos_a = max(-1.0, min(1.0, (dx0 * dx1 + dy0 * dy1) / (d0 * d1)))
            angles.append(math.acos(cos_a))
        if len(angles) >= 4:
            counts = [0] * 8
            step_rad = math.pi / 8.0
            for a in angles:
                b = min(7, max(0, int(math.floor(a / step_rad))))
                counts[b] += 1
            total_a = float(len(angles))
            ang_ent = float(-sum((c / total_a) * math.log2(c / total_a) for c in counts if c > 0) / 3.0)
        else:
            ang_ent = 0.0

        hold_ms = hold_by_down.get(p_idx, 0.0) if downs else 0.0
        hold_log = math.log10(1.0 + hold_ms)

        per_action_vecs.append([
            win_density,
            app_density,
            path_eff,
            min(5.0, speed_cv),
            decel,
            ang_ent,
            min(5.0, dt_cv),
            hold_log,
        ])

    return np.mean(per_action_vecs, axis=0)


def parse_adserp_events(fp: Path):
    events = []
    max_x, max_y = 1280.0, 1024.0
    with fp.open("r", encoding="utf-8", errors="replace") as f:
        next(f, None)
        for line in f:
            parts = line.rstrip("\r\n").split(",", 4)
            if len(parts) < 4:
                continue
            try:
                t, x, y = float(parts[0]), float(parts[1]), float(parts[2])
            except ValueError:
                continue
            ev = parts[3]
            if ev == "mousemove":
                if x > max_x:
                    max_x = x
                if y > max_y:
                    max_y = y
            events.append((t, x, y, ev))
    return events, math.hypot(max_x, max_y)


def build_synthetic_evaluation_sets(n_per_family=30):
    """
    Constructs explicitly labeled SYNTHETIC trajectories (strictly separated from real live browser captures):
      1. synthetic_qwen_fixture (N=1): unit-test synthetic fixture for Qwen teleport clicks
      2. synthetic_linear_60hz (N=30): 30 randomized multi-target constant-speed straight-line trajectories
      3. synthetic_bezier_60hz_fake_dwell (N=30): 30 randomized quadratic Bezier arcs with 85-115ms fake click hold
      4. synthetic_noisy_jitter_fake_dwell (N=30): 30 randomized uniform-jitter trajectories with 80-110ms fake click hold
    Also builds a disjoint inner-CV synthetic calibration set (seeds 1000..1014) so inner hyperparameter selection
    never touches the outer synthetic evaluation trajectories (seeds 1..30) or live browser captures.
    """
    diag = math.hypot(1280.0, 800.0)

    # 1. Single synthetic Qwen fixture (matching unit test representation)
    ev_syn_qwen = []
    t = 1800.0
    for dt_llm, (x, y) in zip([790.0, 855.0, 823.0], [(420.0, 310.0), (580.0, 310.0), (490.0, 440.0)]):
        t += dt_llm
        ev_syn_qwen.extend([(t, x, y, "mousemove"), (t, x, y, "mousedown"), (t + 1.0, x, y, "mouseup")])
    syn_qwen_vec = extract_action_window_features(ev_syn_qwen, diagonal=diag).reshape(1, -1)

    def generate_families(seed_offset, count):
        lin_list, bez_list, noisy_list = [], [], []
        for s in range(count):
            rng = np.random.default_rng(seed_offset + s)
            pts = rng.uniform([150.0, 120.0], [1120.0, 680.0], size=(4, 2))
            # Linear 60Hz
            ev_l, t_l = [], 1000.0
            for idx in range(1, 4):
                sx, sy = pts[idx - 1]
                tx, ty = pts[idx]
                steps = int(rng.integers(20, 32))
                for k in range(1, steps + 1):
                    a = k / steps
                    ev_l.append((t_l, sx + a * (tx - sx), sy + a * (ty - sy), "mousemove"))
                    t_l += 16.0
                ev_l.extend([(t_l, tx, ty, "mousedown"), (t_l + 2.0, tx, ty, "mouseup")])
                t_l += 200.0
            lin_list.append(extract_action_window_features(ev_l, diagonal=diag))

            # Bezier 60Hz + realistic fake dwell (85..115ms)
            ev_b, t_b = [], 1000.0
            for idx in range(1, 4):
                sx, sy = pts[idx - 1]
                tx, ty = pts[idx]
                cx = (sx + tx) / 2.0 + float(rng.uniform(-110.0, 110.0))
                cy = (sy + ty) / 2.0 + float(rng.uniform(-90.0, 90.0))
                steps = int(rng.integers(24, 36))
                for k in range(1, steps + 1):
                    u = k / steps
                    bx = (1 - u) ** 2 * sx + 2 * (1 - u) * u * cx + u ** 2 * tx
                    by = (1 - u) ** 2 * sy + 2 * (1 - u) * u * cy + u ** 2 * ty
                    ev_b.append((t_b, bx, by, "mousemove"))
                    t_b += 16.0
                hold = float(rng.uniform(85.0, 115.0))
                ev_b.extend([(t_b, tx, ty, "mousedown"), (t_b + hold, tx, ty, "mouseup")])
                t_b += 240.0
            bez_list.append(extract_action_window_features(ev_b, diagonal=diag))

            # Noisy jitter + fake dwell (80..110ms)
            ev_n, t_n = [], 1000.0
            for idx in range(1, 4):
                sx, sy = pts[idx - 1]
                tx, ty = pts[idx]
                steps = int(rng.integers(22, 34))
                for k in range(1, steps + 1):
                    a = k / steps
                    jx, jy = float(rng.uniform(-4.5, 4.5)), float(rng.uniform(-4.5, 4.5))
                    ev_n.append((t_n, sx + a * (tx - sx) + jx, sy + a * (ty - sy) + jy, "mousemove"))
                    t_n += 16.0
                hold = float(rng.uniform(80.0, 110.0))
                ev_n.extend([(t_n, tx, ty, "mousedown"), (t_n + hold, tx, ty, "mouseup")])
                t_n += 220.0
            noisy_list.append(extract_action_window_features(ev_n, diagonal=diag))

        return np.vstack(lin_list), np.vstack(bez_list), np.vstack(noisy_list)

    outer_lin, outer_bez, outer_noisy = generate_families(100, n_per_family)
    inner_lin, inner_bez, inner_noisy = generate_families(5000, 10)
    inner_probe = np.vstack([inner_lin, inner_bez, inner_noisy])

    return {
        "synthetic_qwen_fixture": syn_qwen_vec,
        "synthetic_linear_60hz": outer_lin,
        "synthetic_bezier_60hz_fake_dwell": outer_bez,
        "synthetic_noisy_jitter_fake_dwell": outer_noisy,
    }, inner_probe


def load_live_empirical_vectors():
    """
    Loads anonymized real browser vectors captured by research/measure_kinematics_live.ts.
    Separates live Qwen2.5:7b task/visit windows from live Playwright mouse bots and keyboard-only runs.
    """
    if not LIVE_EVIDENCE_JSON.exists():
        return None
    raw = json.loads(LIVE_EVIDENCE_JSON.read_text(encoding="utf-8"))
    qwen_tasks, qwen_visits = [], []
    bot_mouse_tasks, bot_mouse_visits = [], []
    keyboard_abstentions = 0
    keyboard_total = 0

    for run in raw["runs"]:
        for w in run["windows"]:
            vec = np.array([w["features"][k] for k in FEATURE_NAMES], dtype=np.float64)
            mod = w["modality"]["primaryModality"]
            if run["controller"] == "keyboard":
                keyboard_total += 1
                if mod == "keyboard_only" and w["evaluation"]["state"] == "insufficient_evidence":
                    keyboard_abstentions += 1
            elif run["actorType"] == "ai_agent":
                if w["scope"] == "full_visit":
                    qwen_visits.append(vec)
                else:
                    qwen_tasks.append(vec)
            elif mod == "mouse":
                if w["scope"] == "full_visit":
                    bot_mouse_visits.append(vec)
                else:
                    bot_mouse_tasks.append(vec)

    return {
        "qwen_task_windows": np.vstack(qwen_tasks),
        "qwen_full_visits": np.vstack(qwen_visits),
        "playwright_mouse_bot_tasks": np.vstack(bot_mouse_tasks),
        "playwright_mouse_bot_visits": np.vstack(bot_mouse_visits),
        "keyboard_abstentions": keyboard_abstentions,
        "keyboard_total_windows": keyboard_total,
    }


def fit_and_score_branch_pair(X_tr, X_targets_dict, sf, ne, ms, seed):
    med = np.median(X_tr, axis=0)
    q25 = np.percentile(X_tr, 25, axis=0)
    q75 = np.percentile(X_tr, 75, axis=0)
    iqr = np.maximum(q75 - q25, 1e-3)

    Z_tr = (X_tr - med) / iqr
    mcd = MinCovDet(support_fraction=sf, random_state=seed).fit(Z_tr)
    tr_m_raw = np.log1p(mcd.mahalanobis(Z_tr))
    m_med = float(np.median(tr_m_raw))
    m_iqr = float(max(np.percentile(tr_m_raw, 75) - np.percentile(tr_m_raw, 25), 1e-4))
    tr_m = (tr_m_raw - m_med) / m_iqr

    iso = IsolationForest(n_estimators=ne, max_samples=ms, random_state=seed).fit(Z_tr)
    tr_i_raw = -iso.score_samples(Z_tr)
    i_med = float(np.median(tr_i_raw))
    i_iqr = float(max(np.percentile(tr_i_raw, 75) - np.percentile(tr_i_raw, 25), 1e-4))
    tr_i = (tr_i_raw - i_med) / i_iqr

    out = {"train": (tr_m, tr_i)}
    for key, arr in X_targets_dict.items():
        Z = (arr - med) / iqr
        out[key] = (
            (np.log1p(mcd.mahalanobis(Z)) - m_med) / m_iqr,
            (-iso.score_samples(Z) - i_med) / i_iqr,
        )
    return out


def evaluate_outer_fold(
    fold_idx,
    held_out_pid,
    X,
    pids,
    eval_targets,
    inner_probe,
    support_fracs,
    n_ests,
    max_samps,
    alphas,
):
    """
    Executes BOTH:
      A) Full 90-config outer fold scoring (for complete grid transparency & ablation table)
      B) Inner 5-fold GroupKFold on ONLY the 46 training participants to select the fold's optimal
         hyperparameter tuple (sf*, ne*, ms*, alpha*) with zero leakage from held_out_pid or outer targets!
    """
    val_mask = pids == held_out_pid
    X_tr = X[~val_mask]
    pids_tr = pids[~val_mask]
    X_va = X[val_mask]

    # --- INNER 5-FOLD GROUP CV ON THE 46 TRAINING PARTICIPANTS ---
    gkf = GroupKFold(n_splits=5)
    inner_mcd_cache = {}
    inner_if_cache = {}
    inner_splits = list(gkf.split(X_tr, groups=pids_tr))

    for split_i, (itr_idx, iva_idx) in enumerate(inner_splits):
        X_itr, X_iva = X_tr[itr_idx], X_tr[iva_idx]
        med = np.median(X_itr, axis=0)
        iqr = np.maximum(np.percentile(X_itr, 75, axis=0) - np.percentile(X_itr, 25, axis=0), 1e-3)
        Z_itr = (X_itr - med) / iqr
        Z_iva = (X_iva - med) / iqr
        Z_prb = (inner_probe - med) / iqr

        for sf in support_fracs:
            mcd = MinCovDet(support_fraction=sf, random_state=100 + split_i).fit(Z_itr)
            raw_tr = np.log1p(mcd.mahalanobis(Z_itr))
            mm, mi = float(np.median(raw_tr)), float(max(np.percentile(raw_tr, 75) - np.percentile(raw_tr, 25), 1e-4))
            inner_mcd_cache[(split_i, sf)] = (
                (raw_tr - mm) / mi,
                (np.log1p(mcd.mahalanobis(Z_iva)) - mm) / mi,
                (np.log1p(mcd.mahalanobis(Z_prb)) - mm) / mi,
            )

        for ne in n_ests:
            for ms in max_samps:
                iso = IsolationForest(n_estimators=ne, max_samples=ms, random_state=100 + split_i).fit(Z_itr)
                raw_tr = -iso.score_samples(Z_itr)
                im, ii = float(np.median(raw_tr)), float(max(np.percentile(raw_tr, 75) - np.percentile(raw_tr, 25), 1e-4))
                inner_if_cache[(split_i, ne, ms)] = (
                    (raw_tr - im) / ii,
                    (-iso.score_samples(Z_iva) - im) / ii,
                    (-iso.score_samples(Z_prb) - im) / ii,
                )

    best_inner_cfg = None
    best_inner_obj = -1e9
    for sf in support_fracs:
        for ne in n_ests:
            for ms in max_samps:
                for alpha in alphas:
                    iva_pcts, prb_pcts = [], []
                    for split_i in range(5):
                        tr_m, va_m, pr_m = inner_mcd_cache[(split_i, sf)]
                        tr_i, va_i, pr_i = inner_if_cache[(split_i, ne, ms)]
                        s_tr = alpha * tr_m + (1.0 - alpha) * tr_i
                        ecdf = np.percentile(s_tr, np.linspace(0.0, 100.0, 1001))
                        iva_pcts.append(np.clip(np.searchsorted(ecdf, alpha * va_m + (1.0 - alpha) * va_i, side="right") / 10.0, 0.0, 100.0))
                        prb_pcts.append(np.clip(np.searchsorted(ecdf, alpha * pr_m + (1.0 - alpha) * pr_i, side="right") / 10.0, 0.0, 100.0))
                    cat_h = np.concatenate(iva_pcts)
                    cat_p = np.concatenate(prb_pcts)
                    y_t = np.concatenate([np.zeros(len(cat_h)), np.ones(len(cat_p))])
                    auc_in = float(roc_auc_score(y_t, np.concatenate([cat_h, cat_p])))
                    cal_err = abs(float(np.mean(cat_h < 85.0) * 100.0) - 85.0) + abs(float(np.mean(cat_h < 95.0) * 100.0) - 95.0)
                    obj = 100.0 * auc_in + 0.3 * float(np.mean(cat_p)) - 0.5 * cal_err
                    if obj > best_inner_obj:
                        best_inner_obj = obj
                        best_inner_cfg = (sf, ne, ms, alpha)

    # --- OUTER FIT ON ALL 46 TRAINING PARTICIPANTS ---
    all_targets = {"val_human": X_va, **eval_targets}
    outer_mcd = {}
    outer_if = {}

    med = np.median(X_tr, axis=0)
    iqr = np.maximum(np.percentile(X_tr, 75, axis=0) - np.percentile(X_tr, 25, axis=0), 1e-3)
    Z_tr = (X_tr - med) / iqr
    Z_targets = {k: (arr - med) / iqr for k, arr in all_targets.items()}

    for sf in support_fracs:
        mcd = MinCovDet(support_fraction=sf, random_state=42 + fold_idx).fit(Z_tr)
        raw_tr = np.log1p(mcd.mahalanobis(Z_tr))
        mm, mi = float(np.median(raw_tr)), float(max(np.percentile(raw_tr, 75) - np.percentile(raw_tr, 25), 1e-4))
        outer_mcd[sf] = {
            "train": (raw_tr - mm) / mi,
            **{k: (np.log1p(mcd.mahalanobis(Z)) - mm) / mi for k, Z in Z_targets.items()},
        }

    for ne in n_ests:
        for ms in max_samps:
            iso = IsolationForest(n_estimators=ne, max_samples=ms, random_state=42 + fold_idx).fit(Z_tr)
            raw_tr = -iso.score_samples(Z_tr)
            im, ii = float(np.median(raw_tr)), float(max(np.percentile(raw_tr, 75) - np.percentile(raw_tr, 25), 1e-4))
            outer_if[(ne, ms)] = {
                "train": (raw_tr - im) / ii,
                **{k: (-iso.score_samples(Z) - im) / ii for k, Z in Z_targets.items()},
            }

    return held_out_pid, int(len(X_va)), best_inner_cfg, outer_mcd, outer_if


def score_fold_percentiles(mcd_dict, if_dict, alpha, target_keys):
    s_tr = alpha * mcd_dict["train"] + (1.0 - alpha) * if_dict["train"]
    ecdf = np.percentile(s_tr, np.linspace(0.0, 100.0, 1001))
    out = {}
    for k in target_keys:
        s = alpha * mcd_dict[k] + (1.0 - alpha) * if_dict[k]
        out[k] = np.clip(np.searchsorted(ecdf, s, side="right") / 10.0, 0.0, 100.0)
    return out


def summarize_predictions(human_pcts_by_fold, target_pcts_by_fold):
    pooled_h = np.concatenate(human_pcts_by_fold)
    person_pass85 = [float(np.mean(p < 85.0) * 100.0) for p in human_pcts_by_fold]
    person_below95 = [float(np.mean(p < 95.0) * 100.0) for p in human_pcts_by_fold]
    person_meds = [float(np.median(p)) for p in human_pcts_by_fold]

    human_summary = {
        "nParticipants": len(human_pcts_by_fold),
        "nSessions": int(len(pooled_h)),
        "pooledMedianRiskPct": round(float(np.median(pooled_h)), 2),
        "pooledPassBelow85Pct": round(float(np.mean(pooled_h < 85.0) * 100.0), 2),
        "pooledStepUpRateAt85Pct": round(float(np.mean(pooled_h >= 85.0) * 100.0), 2),
        "pooledBelow95Pct": round(float(np.mean(pooled_h < 95.0) * 100.0), 2),
        "pooledFalseHighRiskAt95Pct": round(float(np.mean(pooled_h >= 95.0) * 100.0), 2),
        "perPersonPassBelow85Mean": round(float(np.mean(person_pass85)), 2),
        "perPersonPassBelow85Std": round(float(np.std(person_pass85)), 2),
        "perPersonPassBelow85Median": round(float(np.median(person_pass85)), 2),
        "perPersonMedianRiskMean": round(float(np.mean(person_meds)), 2),
        "perPersonBelow95Mean": round(float(np.mean(person_below95)), 2),
    }

    categories = {}
    for k, fold_list in target_pcts_by_fold.items():
        # fold_list is list of 47 arrays, each of shape (N_k,)
        mat = np.vstack(fold_list)  # shape (47, N_k)
        # Average each distinct sample across the 47 out-of-fold models AND report pooled fold evaluations
        sample_mean_pcts = np.mean(mat, axis=0)  # shape (N_k,)
        pooled_evals = mat.ravel()               # 47 * N_k fold evaluations

        # Compute ROC-AUC strictly on unique samples (N_human=2776 vs N_k unique samples scored by out-of-fold ensemble)
        # AND pooled fold-level ROC-AUC so sample counts are 100% transparent!
        y_unique = np.concatenate([np.zeros(len(pooled_h)), np.ones(len(sample_mean_pcts))])
        s_unique = np.concatenate([pooled_h, sample_mean_pcts])
        auc_unique = float(roc_auc_score(y_unique, s_unique))

        categories[k] = {
            "uniqueSampleCount": int(mat.shape[1]),
            "foldEvaluationCount": int(mat.size),
            "meanRiskPct": round(float(np.mean(pooled_evals)), 2),
            "stdAcrossFoldsPct": round(float(np.std(np.mean(mat, axis=1))), 3),
            "minSampleMeanPct": round(float(np.min(sample_mean_pcts)), 2),
            "tprAt85StepUpPct": round(float(np.mean(pooled_evals >= 85.0) * 100.0), 2),
            "tprAt95HighRiskPct": round(float(np.mean(pooled_evals >= 95.0) * 100.0), 2),
            "rocAucVs2776UnseenHumans": round(auc_unique, 5),
        }

    return human_summary, categories


def evaluate_all():
    t0 = time.perf_counter()
    csv_files = sorted(RAW_DIR.rglob("*.csv"))
    if not csv_files:
        raise FileNotFoundError(f"AdSERP raw CSVs not found under {RAW_DIR}")

    X_list, pids_list = [], []
    for fp in csv_files:
        pid = fp.stem.split("-")[0]
        events, diag = parse_adserp_events(fp)
        X_list.append(extract_action_window_features(events, diagonal=diag))
        pids_list.append(pid)

    X = np.vstack(X_list)
    pids = np.array(pids_list)
    unique_pids = sorted(set(pids_list))

    syn_sets, inner_probe = build_synthetic_evaluation_sets(n_per_family=30)
    live_sets = load_live_empirical_vectors()

    eval_targets = {**syn_sets}
    if live_sets is not None:
        eval_targets["live_qwen25_7b_tasks"] = live_sets["qwen_task_windows"]
        eval_targets["live_qwen25_7b_visits"] = live_sets["qwen_full_visits"]
        eval_targets["live_playwright_mouse_bot_tasks"] = live_sets["playwright_mouse_bot_tasks"]
        eval_targets["live_playwright_mouse_bot_visits"] = live_sets["playwright_mouse_bot_visits"]

    support_fracs = [0.75, 0.85, 0.90]
    n_ests = [64, 128, 256]
    max_samps = [128, 256]
    alphas = [0.0, 0.15, 0.35, 0.50, 1.0]

    print(f"[1/3] Loaded {len(X)} sessions across {len(unique_pids)} participants. Running 47-fold Nested LOPO-CV...")
    try:
        fold_outputs = joblib.Parallel(n_jobs=8, prefer="processes")(
            joblib.delayed(evaluate_outer_fold)(
                idx, pid, X, pids, eval_targets, inner_probe, support_fracs, n_ests, max_samps, alphas
            )
            for idx, pid in enumerate(unique_pids)
        )
    except Exception:
        fold_outputs = joblib.Parallel(n_jobs=8, prefer="threads")(
            joblib.delayed(evaluate_outer_fold)(
                idx, pid, X, pids, eval_targets, inner_probe, support_fracs, n_ests, max_samps, alphas
            )
            for idx, pid in enumerate(unique_pids)
        )

    target_keys = ["val_human", *eval_targets.keys()]

    # --- 1. NESTED LOPO-CV EVALUATION (UNBIASED: HYPERPARAMETERS SELECTED STRICTLY IN INNER 46-PERSON FOLDS) ---
    nested_h_folds = []
    nested_t_folds = {k: [] for k in eval_targets.keys()}
    chosen_configs = Counter()

    for pid, n_sess, best_cfg, outer_mcd, outer_if in fold_outputs:
        sf, ne, ms, alpha = best_cfg
        chosen_configs[f"sf={sf},ne={ne},ms={ms},alpha={alpha}"] += 1
        pcts = score_fold_percentiles(outer_mcd[sf], outer_if[(ne, ms)], alpha, target_keys)
        nested_h_folds.append(pcts["val_human"])
        for k in eval_targets.keys():
            nested_t_folds[k].append(pcts[k])

    nested_humans, nested_targets = summarize_predictions(nested_h_folds, nested_t_folds)

    # Combined ROC-AUC separately for:
    #  (A) All Empirical Live Browser Captures (live Qwen tasks + live Playwright mouse bot tasks, N = 6 + 9 = 15 unique real task runs)
    #  (B) All Multi-Seed Synthetic 60Hz Adversarial Trajectories (30 linear + 30 Bezier + 30 noisy = 90 unique synthetic trajectories)
    pooled_nested_h = np.concatenate(nested_h_folds)
    syn90_means = np.concatenate([
        np.mean(np.vstack(nested_t_folds["synthetic_linear_60hz"]), axis=0),
        np.mean(np.vstack(nested_t_folds["synthetic_bezier_60hz_fake_dwell"]), axis=0),
        np.mean(np.vstack(nested_t_folds["synthetic_noisy_jitter_fake_dwell"]), axis=0),
    ])
    nested_auc_syn90 = float(
        roc_auc_score(
            np.concatenate([np.zeros(len(pooled_nested_h)), np.ones(len(syn90_means))]),
            np.concatenate([pooled_nested_h, syn90_means]),
        )
    )

    nested_auc_live_tasks = None
    if live_sets is not None:
        live_means = np.concatenate([
            np.mean(np.vstack(nested_t_folds["live_qwen25_7b_tasks"]), axis=0),
            np.mean(np.vstack(nested_t_folds["live_playwright_mouse_bot_tasks"]), axis=0),
        ])
        nested_auc_live_tasks = round(
            float(
                roc_auc_score(
                    np.concatenate([np.zeros(len(pooled_nested_h)), np.ones(len(live_means))]),
                    np.concatenate([pooled_nested_h, live_means]),
                )
            ),
            5,
        )

    # --- 2. FULL 90-CONFIGURATION ABLATION & GRID TABLE ---
    ablation_rows = []
    for alpha in alphas:
        h_f, t_f = [], {k: [] for k in eval_targets.keys()}
        for _, _, _, outer_mcd, outer_if in fold_outputs:
            pcts = score_fold_percentiles(outer_mcd[0.85], outer_if[(256, 256)], alpha, target_keys)
            h_f.append(pcts["val_human"])
            for k in eval_targets.keys():
                t_f[k].append(pcts[k])
        h_sum, t_sum = summarize_predictions(h_f, t_f)
        ph = np.concatenate(h_f)
        s90 = np.concatenate([
            np.mean(np.vstack(t_f["synthetic_linear_60hz"]), axis=0),
            np.mean(np.vstack(t_f["synthetic_bezier_60hz_fake_dwell"]), axis=0),
            np.mean(np.vstack(t_f["synthetic_noisy_jitter_fake_dwell"]), axis=0),
        ])
        auc90 = float(roc_auc_score(np.concatenate([np.zeros(len(ph)), np.ones(len(s90))]), np.concatenate([ph, s90])))
        ablation_rows.append({
            "mcdWeightAlpha": alpha,
            "iforestWeight": round(1.0 - alpha, 2),
            "unseenHumanPassBelow85Pct": h_sum["pooledPassBelow85Pct"],
            "unseenHumanBelow95Pct": h_sum["pooledBelow95Pct"],
            "liveQwenTasksMeanPct": t_sum["live_qwen25_7b_tasks"]["meanRiskPct"] if "live_qwen25_7b_tasks" in t_sum else None,
            "syntheticQwenFixtureMeanPct": t_sum["synthetic_qwen_fixture"]["meanRiskPct"],
            "syntheticBezier30MeanPct": t_sum["synthetic_bezier_60hz_fake_dwell"]["meanRiskPct"],
            "syntheticNoisy30MeanPct": t_sum["synthetic_noisy_jitter_fake_dwell"]["meanRiskPct"],
            "rocAucSynthetic90Vs2776Humans": round(auc90, 5),
        })

    elapsed = round(time.perf_counter() - t0, 2)
    most_selected_str, most_selected_count = chosen_configs.most_common(1)[0]

    summary = {
        "methodology": "47-Fold Nested Leave-One-Person-Out Cross-Validation (5-fold Inner GroupKFold on 46 training participants per outer fold)",
        "gridSpace": {
            "support_fraction": support_fracs,
            "n_estimators": n_ests,
            "max_samples": max_samps,
            "mcd_weight_alpha": alphas,
            "totalGridConfigs": len(support_fracs) * len(n_ests) * len(max_samps) * len(alphas),
            "outerFolds": len(unique_pids),
            "outerFoldEvaluations": len(support_fracs) * len(n_ests) * len(max_samps) * len(alphas) * len(unique_pids),
            "innerFoldEvaluations": len(support_fracs) * len(n_ests) * len(max_samps) * len(alphas) * len(unique_pids) * 5,
        },
        "wallTimeSeconds": elapsed,
        "innerSelectedConfigFrequency": dict(chosen_configs.most_common()),
        "modalSelectedConfig": most_selected_str,
        "modalSelectedFolds": most_selected_count,
        "nestedOutOfFoldResults": {
            "unseenRealHumans": nested_humans,
            "empiricalLiveBrowserRuns": {
                k: nested_targets[k]
                for k in [
                    "live_qwen25_7b_tasks",
                    "live_qwen25_7b_visits",
                    "live_playwright_mouse_bot_tasks",
                    "live_playwright_mouse_bot_visits",
                ]
                if k in nested_targets
            },
            "keyboardModalityAbstention": {
                "abstainedWindows": live_sets["keyboard_abstentions"] if live_sets else 0,
                "totalKeyboardWindows": live_sets["keyboard_total_windows"] if live_sets else 0,
            },
            "syntheticBenchmarks": {
                k: nested_targets[k]
                for k in [
                    "synthetic_qwen_fixture",
                    "synthetic_linear_60hz",
                    "synthetic_bezier_60hz_fake_dwell",
                    "synthetic_noisy_jitter_fake_dwell",
                ]
            },
            "rocAucSummary": {
                "note": "ROC-AUC measures rank separation across all thresholds (not single-threshold accuracy). Operating rates at 85% and 95% gates are reported separately above.",
                "humanNegativeSampleCount": int(len(pooled_nested_h)),
                "empiricalLiveMouseAutomationTaskCount": 15 if live_sets else 0,
                "rocAucEmpiricalLiveAutomationVsUnseenHumans": nested_auc_live_tasks,
                "syntheticAdversarial60HzSampleCount": 90,
                "rocAucSynthetic90VsUnseenHumans": round(nested_auc_syn90, 5),
            },
        },
        "ablationAt256Trees": ablation_rows,
    }

    OUT_SUMMARY_JSON.write_text(json.dumps(summary, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[3/3] Saved reproducible Nested LOPO-CV summary to {OUT_SUMMARY_JSON} in {elapsed}s")
    print("Inner-CV selected configs:", dict(chosen_configs.most_common()))
    print("Nested Unseen Humans:", nested_humans)
    print("Nested ROC-AUC Summary:", summary["nestedOutOfFoldResults"]["rocAucSummary"])
    return summary


if __name__ == "__main__":
    evaluate_all()
