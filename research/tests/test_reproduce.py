"""Exercise all gates on disposable synthetic inputs, without marking any real gate as accepted."""

import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from test_dataset import samples, groups
from dataset import FEATURES, assign, digest, save, qc, load
from evaluate import evaluate
from holdout import authorize
from prepare import prepare
from train import train_dev


def fixture(rows, source):
    records, links = [], []
    for r in rows:
        records.append({key: r[key] for key in ("session", "quality", "tasks", "rejected")})
        links.append(
            dict(
                session=r["session"],
                origin=r["origin"],
                verified=True,
                phase="main",
                participantCode=r["group"],
                controllerGroupId=r["group"],
                consentActive=True,
                visitDay=1,
                evidenceRef="synthetic",
                costUSD=0,
                decisionCalls=1,
                model="test",
                provider="test",
            )
        )
    return dict(
        records=records, featureNames=FEATURES, schemaVersion=1, featureVersion="study-v1", source=source
    ), links


class Reproduce(unittest.TestCase):
    def test_synthetic_gate_rehearsal(self):
        with TemporaryDirectory() as tmp:
            folder = Path(tmp)
            ids = assign(groups())
            rows, held = [], []
            for r in samples():
                (held if r["origin"] != "human" and ids[r["group"]][1] == "test" else rows).append(r)
            main, links = fixture(rows, "main")
            approval = dict(
                G1=True,
                source="observed",
                record="test-only",
                quality=qc(samples()),
                replay=True,
                withdrawal=True,
                restart=True,
            )
            with self.assertRaises(ValueError):
                prepare(main, links, groups(), [], dict(approval, replay=False), folder)
            with self.assertRaises(ValueError):
                prepare(dict(main, source="rehearsal"), links, groups(), [], approval, folder)
            g2 = prepare(main, links, groups(), [], approval, folder)
            dev = folder / "development"
            with self.assertRaises(ValueError):
                train_dev(dev, {"G2": "invalid"})
            g3 = train_dev(dev, dict(G2=g2, record="test-only"))
            lock = dict(G3=g3, record="test-only", selected="logistic-fused")
            authorize(folder, lock, held[0]["group"])
            with self.assertRaises(ValueError):
                authorize(folder, lock, load(dev / "train.json")[0]["group"])
            snap, manifest = fixture(held, "holdout")
            runs = [
                dict(
                    runId=r["session"],
                    studySessionId=r["session"],
                    source="holdout",
                    lock=digest(lock),
                    controllerGroupId=r["group"],
                    status="completed",
                )
                for r in held
            ]
            files = [folder / f"fixture-{i}.json" for i in range(3)]
            for path, value in zip(files, [runs, snap, manifest]):
                save(path, value)
            self.assertEqual(evaluate(folder, lock, *files), evaluate(folder, lock, *files))
            with self.assertRaises(ValueError):
                evaluate(folder, dict(lock, selected="rules-v1-fused"), *files)
