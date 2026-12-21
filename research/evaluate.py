"""P23/P24. Frozen comparisons and a separate, append-only evaluation record."""

import sys
from collections import Counter
from pathlib import Path

import numpy as np
from scipy.stats import binomtest
from sklearn.metrics import average_precision_score, auc, precision_recall_curve

from dataset import SEED, ORIGINS, digest, disjoint, join, load, require, save
from train import vectors, scores


def interval(hits, groups):
    labels = sorted(set(groups))
    if len(labels) < 2:
        return None
    counts = np.array([[sum(hits[groups == g]), sum(groups == g)] for g in labels])
    sampled = np.random.default_rng(SEED).integers(0, len(labels), size=(2000, len(labels)))
    totals = counts[sampled].sum(axis=1)
    bounds = np.quantile(totals[:, 0] / totals[:, 1], [0.025, 0.975])
    return bounds.tolist() if bounds[0] != bounds[1] else None


def metrics(rows, policy, view):
    x, y, groups = vectors(rows)
    s = scores(policy.get("model"), x, view)
    high = s >= policy["lowBelow"]
    result = dict(
        coverage=[len(s), 3 * len(rows)],
        abstentions=3 * len(rows) - len(s),
        ambiguous=int((high & (s < policy["verifyAt"])).sum()),
        groups=len(set(r["group"] for r in rows)),
    )
    for label, key in [(0, "humanAlarm"), (1, "automationRecall")]:
        mask = y == label
        hits = high[mask]
        ids = groups[mask]
        result[key] = [int(hits.sum()), len(hits)]
        result[key + "Cluster95"] = interval(hits, ids)
        if not label and len(hits):
            total = len(set(ids))
            affected = len(set(ids[hits]))
            limits = binomtest(affected, total).proportion_ci()
            result["personAlarm"] = [affected, total]
            result["personExact95"] = [limits.low, limits.high]
    if len(set(y)) == 2:
        precision, recall, _ = precision_recall_curve(y, s)
        result.update(
            prAuc=float(auc(recall, precision)), averagePrecision=float(average_precision_score(y, s))
        )
    return result


def final_report(rows, table, selected):
    require(selected in ("logistic-fused", "rules-v1-fused"), "select a deployed policy")
    disjoint(rows)
    report = {"overall": {k: metrics(rows, v["policy"], k.split("-")[-1]) for k, v in table.items()}}
    for origin in ORIGINS:
        part = [r for r in rows if r["origin"] == origin]
        report[origin] = (
            metrics(part, table[selected]["policy"], "fused") if part else {"status": "not_run"}
        )
    burden = [t["burden"] for r in rows for t in r["tasks"] if t and t["burden"]]
    elapsed = [b["durationMs"] for b in burden if b["durationMs"] is not None]
    report["stepUp"] = dict(
        outcomes=dict(Counter(b["outcome"] or "unfinished" for b in burden)),
        p50p95Ms=np.percentile(elapsed, [50, 95]).tolist() if elapsed else None,
    )
    report["costUSD"] = sum(r["cost"] for r in rows)
    return report


def evaluate(folder, approval, runs, snapshot, links):
    dev, blind = folder / "development", folder / "blind"
    val = load(dev / "validation-results.json")
    manifest = load(dev / "manifest.json")
    require(
        approval.get("G3") == digest(val)
        and approval.get("record")
        and val["manifest"] == digest(manifest),
        "G3 approval or model mismatch",
    )
    selected = approval["selected"]
    require(selected in ("logistic-fused", "rules-v1-fused"), "unknown deployment")
    # Open blind inputs only after the decision, model and threshold lock is verified.
    held = load(blind / "test.json")
    mapping = load(blind / "mapping.json")
    require(
        digest(held) == manifest["hashes"]["test"] and digest(mapping) == manifest["registry"],
        "blind hash",
    )
    training = []
    for name in ("train", "validation"):
        rows = load(dev / (name + ".json"))
        require(digest(rows) == manifest["hashes"][name], "development changed")
        training.append(rows)
    raw = load(snapshot)
    require(raw.get("source") == "holdout", "holdout source required")
    automated = join(raw, load(links))
    require(
        all(r["origin"] != "human" and mapping[r["group"]] == [r["origin"], "test"] for r in automated),
        "out of scope holdout",
    )
    log = load(runs)
    require(len(set(r["runId"] for r in log)) == len(log), "duplicate run")
    require(
        all(
            r["status"] in ("completed", "failed", "timeout", "not_run")
            and r["source"] == "holdout"
            and r["lock"] == digest(approval)
            and mapping[r["controllerGroupId"]][1] == "test"
            for r in log
        ),
        "wrong run lock",
    )
    require(
        {r["session"] for r in automated} == {r["studySessionId"] for r in log if r["studySessionId"]},
        "missing run records",
    )
    linked = {r["studySessionId"]: r for r in log if r["studySessionId"]}
    require(len(linked) == sum(bool(r["studySessionId"]) for r in log), "duplicate visit")
    require(
        all(linked[r["session"]]["controllerGroupId"] == r["group"] for r in automated),
        "controller mismatch",
    )
    require(
        {r["controllerGroupId"] for r in log if r["status"] != "not_run"}
        >= {g for g, v in mapping.items() if v == ["scripted_bot", "test"]},
        "missing holdout family",
    )
    disjoint(*training, held + automated)
    return dict(
        lock=digest(approval),
        manifest=digest(manifest),
        inputs=digest([held, automated, log]),
        statusCounts=dict(Counter(r["status"] for r in log)),
        results=final_report(held + automated, val["comparisons"], selected),
    )


if __name__ == "__main__":
    folder, approval, runs, snapshot, links = sys.argv[1:]
    result = evaluate(Path(folder), load(approval), runs, snapshot, links)
    out = Path(folder) / "final.json"
    if out.exists():
        require(digest(load(out)) == digest(result), "new version required")
    else:
        save(out, result)
    print(digest(result))
