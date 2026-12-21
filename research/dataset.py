"""P07B/P08/P10. Private inputs stay outside the source tree under data/."""

import hashlib
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

FEATURES = ["durationMs", "requestCount", "duplicateCount", "failedCount"]
ORIGINS = ("human", "scripted_bot", "ai_agent")
SEED = 1731


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def digest(obj):
    return hashlib.sha256(
        json.dumps(obj, sort_keys=True, separators=(",", ":"), allow_nan=False).encode()
    ).hexdigest()


def load(path):
    return json.loads(Path(path).read_text())


def save(path, obj):
    path = Path(path)
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with path.open("x") as f:
        path.chmod(0o600)
        json.dump(obj, f, sort_keys=True, allow_nan=False, indent=2)


def check_snapshot(snapshot):
    require(
        snapshot["featureVersion"] == "study-v1"
        and snapshot["schemaVersion"] == 1
        and snapshot["featureNames"] == FEATURES,
        "feature contract",
    )
    for record in snapshot["records"]:
        require(len(record["tasks"]) <= 3, "task count")
        for task in filter(None, record["tasks"]):
            f = task["features"]
            require(
                set(f) == set(FEATURES)
                and all(v is None or type(v) is int and 0 <= v <= 2**53 - 1 for v in f.values()),
                "feature leakage",
            )
            if task["eligible"]:
                require(
                    all(v is not None for v in f.values())
                    and f["requestCount"] - f["duplicateCount"] - f["failedCount"] >= 2,
                    "invalid evidence",
                )


def join(snapshot, manifest):
    check_snapshot(snapshot)
    rows = snapshot["records"]
    links = {r["session"]: r for r in manifest}
    require(len(links) == len(manifest) == len(rows) == len({r["session"] for r in rows}), "duplicate")
    result = []
    for row in rows:
        link = links.get(row["session"])
        require(link and link["origin"] in (*ORIGINS, "unknown") and row["session"], "missing link")
        origin = link["origin"]
        human = origin == "human"
        group = link.get("participantCode" if human else "controllerGroupId")
        if origin != "unknown":
            require(
                isinstance(group, str)
                and group.strip()
                and link.get("verified") is True
                and link.get("evidenceRef"),
                "unverified",
            )
            if human:
                require(link.get("consentActive") is True and link.get("visitDay") in (1, 2), "consent")
            if origin == "ai_agent":
                require(
                    link.get("decisionCalls", 0) > 0
                    and link.get("model")
                    and link.get("provider")
                    and link.get("costUSD") == 0,
                    "agent evidence",
                )
        result.append(
            dict(
                row,
                group=group,
                origin=origin,
                day=link.get("visitDay"),
                phase=link["phase"],
                cost=link.get("costUSD", 0),
            )
        )
    return result


def qc(rows):
    answer = {}
    for origin in (*ORIGINS, "unknown"):
        part = [r for r in rows if r["origin"] == origin]
        if not part:
            answer[origin] = {"status": "not_run"}
            continue
        n = len(part)
        expected = 3 * n
        valid = sum(r["quality"]["validBatches"] for r in part)
        total = sum(r["quality"]["batches"] + r["rejected"] for r in part)
        ordered = sum(r["quality"]["ordered"] for r in part)
        complete = sum(r["quality"]["completedTasks"] for r in part)
        values = defaultdict(list)
        for r in part:
            for t in filter(None, r["tasks"]):
                for source in ("browser", "server"):
                    for key, v in t[source].items():
                        if type(v) in (float, int) and math.isfinite(v):
                            values[source + "." + key].append(v)
        available = {k: [len(v), expected, len(set(v))] for k, v in values.items()}
        variable = [
            k
            for k, (count, _, distinct) in available.items()
            if count / expected >= 0.9 and distinct >= 3
        ]
        required = [
            "browser.durationMs",
            "server.requestCount",
            "server.failedCount",
            "server.duplicateCount",
        ]
        ok = (
            total > 0
            and valid / total >= 0.95
            and ordered / n >= 0.95
            and len(variable) >= 3
            and all(available.get(k, [0])[0] / expected >= 0.9 for k in required)
            and all(any(k.startswith(s) for k in variable) for s in ("browser.", "server."))
        )
        days = Counter((r["group"], r["day"]) for r in part)
        answer[origin] = dict(
            schema=[valid, total],
            order=[ordered, n],
            completion=[complete, expected],
            missingTasks=expected - complete,
            groups=len({r["group"] for r in part}),
            repeatedDays=sum(c - 1 for c in days.values()) if origin == "human" else None,
            costUSD=sum(r["cost"] for r in part),
            signals=available,
            variable=variable,
            failures=sum(r["quality"]["failures"] for r in part),
            status="candidate" if ok and origin != "unknown" else "blocked",
        )
    return answer


def assign(groups, seed=SEED):
    """Group registry includes reserved families with no runs yet. No features are read."""
    mapping = {}
    for origin in ORIGINS:
        ids = [r["group"] for r in groups if r["origin"] == origin]
        if origin == "ai_agent" and not ids:
            continue
        require(all(isinstance(g, str) and g.strip() for g in ids), "undefined group")
        ids.sort(key=lambda g: digest([seed, g]))
        n = len(ids)
        if origin == "human":
            require(n >= 24, "insufficient human groups")
            train, val = (14, 5) if n == 24 else (round(n * 0.6), round(n * 0.2))
        elif origin == "scripted_bot":
            require(n >= 6, "controller count")
            reserved = {"goal-stack", "screen-state"}
            if reserved.intersection(ids):
                require(reserved.issubset(ids), "both holdout families required")
                ids.sort(key=lambda g: g in reserved)
            train, val = n - 3, 1
        else:
            require(n >= 3, "agent count")
            train, val = n - 2, 1
        for i, g in enumerate(ids):
            require(g not in mapping, "duplicate group")
            mapping[g] = [origin, "train" if i < train else "validation" if i < train + val else "test"]
    require(len(mapping) == len(groups), "unknown origin")
    return mapping


def split(rows, mapping, pilot):
    buckets = {"train": [], "validation": [], "test": []}
    seen = set()
    for row in rows:
        sid, g = row["session"], row["group"]
        require(sid and sid not in seen and g in mapping and row["phase"] == "main", "invalid session")
        require(g not in pilot and mapping[g][0] == row["origin"], "pilot or label leak")
        seen.add(sid)
        buckets[mapping[g][1]].append(row)
    return buckets


def disjoint(*parts):
    seen_groups, seen_sessions = set(), set()
    for rows in parts:
        groups = {r["group"] for r in rows}
        sessions = {r["session"] for r in rows}
        require(
            len(sessions) == len(rows) and not (groups & seen_groups or sessions & seen_sessions),
            "group/session leakage",
        )
        require(
            all(
                r["phase"] == "main" and r["origin"] in ORIGINS and r["group"] and r["session"]
                for r in rows
            ),
            "unknown group",
        )
        seen_groups.update(groups)
        seen_sessions.update(sessions)
