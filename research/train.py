"""Fit only on development/train. No test input or directory traversal."""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.model_selection import StratifiedGroupKFold, cross_val_score
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from dataset import FEATURES, SEED, digest, disjoint, load, require, save

SUBSETS = {"browser": [0], "server": [1, 2, 3], "fused": [0, 1, 2, 3]}


def vectors(rows):
    x, y, groups = [], [], []
    for row in rows:
        for task in filter(None, row["tasks"]):
            if not task["eligible"]:
                continue
            features = task["features"]
            require(set(features) == set(FEATURES), "feature mismatch")
            values = [features[name] for name in FEATURES]
            require(
                all(type(v) is int and v >= 0 for v in values) and values[1] - sum(values[2:]) >= 2,
                "insufficient evidence",
            )
            x.append(values)
            y.append(int(row["origin"] != "human"))
            groups.append(row["group"])
    return np.asarray(x, dtype=float).reshape(-1, 4), np.asarray(y), np.asarray(groups)


def scores(model, x, view):
    if model is None:
        # Contributions of the existing rules-v1 policy, without renormalizing ablations.
        fast = np.maximum(0, 1 - x[:, 0] / 1000)
        failures = (x[:, 2] + x[:, 3]) / x[:, 1]
        return 0.6 * fast * (view != "server") + 0.4 * failures * (view != "browser")
    z = ((x - model["mean"]) / model["scale"]) @ model["weights"] + model["intercept"]
    return 1 / (1 + np.exp(-np.clip(z, -700, 700)))


def fit(x, y, groups, view):
    cols = SUBSETS[view]
    pipe = make_pipeline(
        SimpleImputer(strategy="median"),
        StandardScaler(),
        LogisticRegression(random_state=SEED, max_iter=1000),
    )
    # Complete evidence is required by P13. Imputation cannot rescue abstentions.
    require(all(len(set(groups[y == label])) >= 2 for label in [0, 1]), "too few training groups")
    cv = StratifiedGroupKFold(n_splits=2, shuffle=True, random_state=SEED)
    folds = list(cv.split(x, y, groups))
    require(all(len(set(y[a])) == len(set(y[b])) == 2 for a, b in folds), "single-class fold")
    cv_scores = cross_val_score(
        pipe, x[:, cols], y, cv=folds, scoring="average_precision", error_score="raise"
    )
    pipe.fit(x[:, cols], y)
    scale, classifier = pipe[1], pipe[2]

    def padded(values, default):
        out = np.full(4, default, dtype=float)
        out[cols] = values
        return out.tolist()

    model = dict(
        featureVersion="study-v1",
        featureNames=FEATURES,
        mean=padded(scale.mean_, 0),
        scale=padded(scale.scale_, 1),
        weights=padded(classifier.coef_[0], 0),
        intercept=float(classifier.intercept_[0]),
    )
    model["version"] = "logistic-" + digest(model)[:16]
    return model, cv_scores.tolist(), pipe


def threshold(y, s):
    candidates, curve = [], []
    for low in np.arange(1, 100) / 100:
        alarms = s >= low
        decided = (s < low) | (s >= min(1.0, low + 0.1))
        curve.append(
            dict(
                lowBelow=float(low),
                humanAlerts=int(alarms[y == 0].sum()),
                automationAlerts=int(alarms[y == 1].sum()),
                outsideBand=int(decided.sum()),
            )
        )
        alarm = float(np.mean(s[y == 0] >= low))
        recall = float(np.mean(s[y == 1] >= low))
        candidates.append((alarm > 0.05, max(alarm - 0.05, 0), -recall, alarm, float(low)))
    missed, _, negative_recall, alarm, low = min(candidates)
    # Keep the verification boundary above the low-risk cutoff; both routes request step-up.
    return dict(
        lowBelow=low,
        verifyAt=min(1.0, low + 0.1),
        targetMet=not bool(missed),
        humanAlarm=alarm,
        recall=-negative_recall,
        sensitivity=dict(humans=int(sum(y == 0)), automations=int(sum(y == 1)), curve=curve),
    )


def controller_audit(rows, groups, scores, cutoff):
    """Aggregate dispersion only. Controller IDs never enter the estimator or the output."""
    audit = {}
    for origin in ("scripted_bot", "ai_agent"):
        visits = [r for r in rows if r["origin"] == origin]
        if not visits:
            audit[origin] = {"status": "not_run"}
            continue
        ids = {r["group"] for r in visits}
        parts = [scores[groups == g] for g in sorted(ids)]
        rates = [float(np.mean(v >= cutoff)) for v in parts if len(v)]
        audit[origin] = dict(
            groups=len(ids),
            scoredGroups=len(rates),
            coverage=[sum(map(len, parts)), len(visits) * 3],
            alerts=sum(int((v >= cutoff).sum()) for v in parts),
            familyRateRange=[min(rates), max(rates)] if len(rates) > 1 else None,
            status="limited" if len(rates) < 2 else "descriptive",
        )
    return audit


def parity(policy, data, expected):
    result = subprocess.run(
        [
            "node",
            "-r",
            "ts-node/register/transpile-only",
            "-r",
            "tsconfig-paths/register",
            "research/parity.ts",
        ],
        check=True,
        capture_output=True,
        text=True,
        input=json.dumps([policy, data.tolist()]),
        env={**__import__("os").environ, "TS_NODE_PROJECT": "scripts/tsconfig.research.json"},
    )
    observed = json.loads(result.stdout)
    require(
        len(expected) == len(observed) and np.max(np.abs(expected - observed)) <= 1e-6, "P13 parity"
    )


def validate(train, validation, check=True):
    disjoint(train, validation)
    x, y, g = vectors(train)
    vx, vy, vg = vectors(validation)
    require(len(set(vy)) == 2, "validation needs both classes")
    table = {}
    for view in SUBSETS:
        model, cv, pipe = fit(x, y, g, view)
        for kind, m in [("rules-v1", None), ("logistic", model)]:
            s = scores(m, vx, view)
            decision = threshold(vy, s)
            policy = dict(
                mode=kind,
                version="val-" + digest([kind, m, decision, view])[:16],
                lowBelow=decision["lowBelow"],
                verifyAt=decision["verifyAt"],
            )
            if m:
                policy["model"] = m
            if view == "fused" and check:
                expected = pipe.predict_proba(vx)[:, 1] if m else s
                parity(policy, vx, expected)
            table[kind + "-" + view] = dict(
                policy=policy,
                validation=decision,
                controllerAudit=controller_audit(validation, vg, s, policy["lowBelow"]),
                averagePrecision=float(average_precision_score(vy, s)),
                cv=cv if m else None,
                groups=len(set(vg)),
                coverage=[len(vy), 3 * len(validation)],
                ambiguous=int(((s >= policy["lowBelow"]) & (s < policy["verifyAt"])).sum()),
            )
    return table


def train_dev(folder, g2):
    manifest = load(folder / "manifest.json")
    require(
        g2.get("G2") == digest(manifest) and g2.get("record") and manifest["source"] == "observed",
        "G2 approval required",
    )
    parts = []
    for name in ("train", "validation"):
        rows = load(folder / (name + ".json"))
        require(digest(rows) == manifest["hashes"][name], "snapshot changed")
        parts.append(rows)
    result = dict(manifest=digest(manifest), comparisons=validate(*parts))
    save(folder / "validation-results.json", result)
    return digest(result)


if __name__ == "__main__":
    print(train_dev(Path(sys.argv[1]), load(sys.argv[2])))
