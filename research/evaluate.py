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


def reconcile(log, visits, mapping, lock):
    """Track all runs, including failures before consent and unlabelled partial sessions."""
    reserved = {g: o for g, (o, part) in mapping.items() if part == "test" and o != "human"}
    require(len(set(r["runId"] for r in log)) == len(log), "duplicate run")
    linked, elapsed, attempted = {}, [], set()
    for run in log:
        family, sid, status = run["controllerGroupId"], run["studySessionId"], run["status"]
        require(
            run["source"] == "holdout"
            and run["lock"] == lock
            and family in reserved
            and status in ("completed", "failed", "timeout", "not_run"),
            "wrong run lock",
        )
        require(
            run["costUSD"] == 0 and type(run["durationMs"]) is int and run["durationMs"] >= 0,
            "invalid cost or duration",
        )
        if status == "not_run":
            require(not sid and not run["steps"], "unexpected activity")
        else:
            attempted.add(family)
            elapsed.append(run["durationMs"])
        if status == "completed":
            require(sid and run["origin"] == reserved[family] and run["steps"], "missing completion")
            if reserved[family] == "ai_agent":
                require(
                    run.get("model")
                    and run.get("provider")
                    and run.get("promptHash")
                    and all(
                        s.get("usage", {}).get("costUSD") == 0
                        and all(
                            type(s["usage"].get(k)) is int and s["usage"][k] > 0
                            for k in ("input", "output")
                        )
                        for s in run["steps"]
                    ),
                    "missing agent evidence",
                )
        else:
            require(run["origin"] == "unknown", "unverified origin")
        if sid:
            require(sid not in linked, "duplicate visit")
            linked[sid] = run
    require(set(linked) == {r["session"] for r in visits}, "missing run records")
    require(
        {g for g, o in reserved.items() if o == "scripted_bot"} <= attempted, "missing holdout family"
    )
    require(set(reserved) == {r["controllerGroupId"] for r in log}, "missing agent status")
    verified = []
    for row in visits:
        run = linked[row["session"]]
        require(row["phase"] == "main", "wrong phase")
        if row["origin"] == "unknown":
            continue
        require(
            run["origin"] == row["origin"]
            and run["controllerGroupId"] == row["group"]
            and run["status"] == "completed",
            "controller mismatch",
        )
        verified.append(row)
    return verified, dict(
        unlabelledVisits=len(visits) - len(verified),
        beforeSession=sum(
            r["status"] in ("failed", "timeout") and not r["studySessionId"] for r in log
        ),
        runP50P95Ms=np.percentile(elapsed, [50, 95]).tolist() if elapsed else None,
        attempted=len(elapsed),
        byOrigin={
            origin: dict(
                Counter(r["status"] for r in log if reserved[r["controllerGroupId"]] == origin)
            )
            for origin in ("scripted_bot", "ai_agent")
        },
        costUSD=sum(r["costUSD"] for r in log),
    )


def quality_metrics(rows, metadata, policy):
    from collection import summarize

    summarize(rows, metadata)
    by_id = {r["session"]: r for r in rows}
    report = {}
    for field in ("browser", "interaction"):
        report[field] = {}
        for label in sorted({m[field] for m in metadata}):
            part = [by_id[m["session"]] for m in metadata if m[field] == label]
            report[field][label] = metrics(part, policy, "fused")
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
    visits = join(raw, load(links))
    log = load(runs)
    automated, operational = reconcile(log, visits, mapping, digest(approval))
    require(
        not {r["session"] for r in visits} & {r["session"] for part in [*training, held] for r in part},
        "session leakage",
    )
    metadata = load(blind / "quality.json")
    require(digest(metadata) == manifest["quality"], "quality table changed")
    disjoint(*training, held + automated)
    results = final_report(held + automated, val["comparisons"], selected)
    for origin, counts in operational["byOrigin"].items():
        if results[origin].get("status") == "not_run" and sum(counts.values()) > counts.get(
            "not_run", 0
        ):
            results[origin] = {"status": "no_verified_visits"}
    return dict(
        lock=digest(approval),
        manifest=digest(manifest),
        inputs=digest([held, visits, log, metadata]),
        operational=operational,
        quality=quality_metrics(held, metadata, val["comparisons"][selected]["policy"]),
        statusCounts=dict(Counter(r["status"] for r in log)),
        results=results,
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
