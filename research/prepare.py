"""Private operator CLI. Do not share the registry, QC inputs or blind directory."""

import sys
import json
from collections import Counter
from pathlib import Path
from dataset import SEED, assign, digest, disjoint, join, load, qc, require, save, split


def prepare(snapshot, links, registry, pilot_groups, approval, folder):
    require(
        approval.get("G1") is True and approval.get("record") and approval.get("source") == "observed",
        "approved G1 record required",
    )
    quality = approval["quality"]
    require(
        all(quality[o]["status"] == "candidate" for o in ["human", "scripted_bot"])
        and quality["unknown"]["status"] == "not_run"
        and quality["ai_agent"]["status"] in ("candidate", "not_run")
        and all(approval.get(k) is True for k in ("replay", "withdrawal", "restart")),
        "G1 quality or integrity checks incomplete",
    )
    require(snapshot.get("source") == "main", "rehearsal not allowed")
    rows = join(snapshot, links)
    mapping = assign(registry)
    parts = split(rows, mapping, set(pilot_groups))
    disjoint(*parts.values())
    require(all(parts.values()), "empty partition")
    require(all(r["origin"] == "human" for r in parts["test"]), "automation holdout must wait for G3")
    require(
        {r["group"] for r in rows}
        == {g for g, (o, p) in mapping.items() if p != "test" or o == "human"},
        "registry and recorded visits differ",
    )
    meta = dict(
        seed=SEED,
        version=1,
        source="observed",
        approval=digest(approval),
        snapshot=digest(snapshot),
        registry=digest(mapping),
        pilot=digest(sorted(pilot_groups)),
        hashes={k: digest(v) for k, v in parts.items()},
        counts={k: dict(Counter(r["origin"] for r in v)) for k, v in parts.items()},
    )
    # No test session, group ID or outcomes in development inputs.
    save(folder / "blind" / "test.json", parts["test"])
    save(folder / "blind" / "mapping.json", mapping)
    for name in ("train", "validation"):
        save(folder / "development" / (name + ".json"), parts[name])
    save(folder / "development" / "manifest.json", meta)
    return digest(meta)


if __name__ == "__main__":
    command, snapshot, manifest, *args = sys.argv[1:]
    if command == "qc":
        raw = load(snapshot)
        require(raw.get("source") == "pilot", "pilot source required")
        rows = join(raw, load(manifest))
        require(all(r["phase"] == "pilot" for r in rows), "pilot only")
        print(json.dumps(qc(rows), sort_keys=True))
    elif command == "split":
        registry, pilot, approval, folder = args
        require(not Path(folder).exists(), "use a new version directory")
        print(
            prepare(
                load(snapshot), load(manifest), load(registry), load(pilot), load(approval), Path(folder)
            )
        )
    else:
        raise ValueError("qc or split")
