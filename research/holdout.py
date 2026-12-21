"""Run only on the separate lab machine after G3. Never read the test scores here."""

import os
import subprocess
import sys
from pathlib import Path
from dataset import load, digest, require


def authorize(root, approval, group):
    result = load(root / "development" / "validation-results.json")
    manifest = load(root / "development" / "manifest.json")
    require(
        approval.get("G3") == digest(result)
        and approval.get("record")
        and result["manifest"] == digest(manifest),
        "G3 required",
    )
    require(approval["selected"] in ("rules-v1-fused", "logistic-fused"), "invalid selection")
    mapping = load(root / "blind" / "mapping.json")
    require(
        digest(mapping) == manifest["registry"] and group in mapping and mapping[group][1] == "test",
        "not reserved",
    )
    return result["comparisons"][approval["selected"]]["policy"]


if __name__ == "__main__":
    import hashlib
    import json

    folder, lock, family, seed = sys.argv[1:]
    approval = load(lock)
    model = os.environ.get("HUMANPASS_LOCAL_MODEL", "")
    group = "local-" + hashlib.sha256(model.encode()).hexdigest()[:16] if family == "agent" else family
    policy = authorize(Path(folder), approval, group)
    require(family in ("screen-state", "goal-stack", "agent"), "invalid controller")
    serialized = json.dumps(policy, sort_keys=True)
    env = dict(
        os.environ,
        HUMANPASS_G3=digest(approval),
        HUMANPASS_EXPECT_POLICY=policy["version"],
        HUMANPASS_POLICY_HASH=hashlib.sha256(serialized.encode()).hexdigest(),
    )
    print(json.dumps(policy, sort_keys=True), flush=True)
    subprocess.run(["npm", "run", "study:run", "--", family, str(int(seed))], env=env, check=True)
