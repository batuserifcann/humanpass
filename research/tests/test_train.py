import unittest
from test_dataset import groups, samples
from dataset import split, assign, digest
from train import validate


class Pipeline(unittest.TestCase):
    def test_train_only_and_typescript_parity(self):
        parts = split(samples(), assign(groups()), set())
        train, val = parts["train"], parts["validation"]
        result = validate(train, val)
        self.assertEqual(len(result), 6)
        self.assertEqual(digest(result), digest(validate(train, val, False)))
        before = result["logistic-fused"]["policy"]["model"]
        val[0]["tasks"][0]["features"]["durationMs"] = 100000
        self.assertEqual(before, validate(train, val, False)["logistic-fused"]["policy"]["model"])
        with self.assertRaises(ValueError):
            validate(train, train, False)

    def test_frozen_report(self):
        from evaluate import final_report, evaluate
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from dataset import save

        parts = split(samples(), assign(groups()), set())
        val = validate(parts["train"], parts["validation"], False)
        report = final_report(parts["test"], val, "rules-v1-fused")
        self.assertEqual(report["human"]["personAlarm"][1], 8)
        self.assertEqual(report["scripted_bot"]["groups"], 2)
        self.assertNotEqual(report["human"]["personExact95"], [0, 0])
        self.assertEqual(report, final_report(parts["test"], val, "rules-v1-fused"))
        with TemporaryDirectory() as folder:
            root = Path(folder)
            save(root / "development" / "manifest.json", {})
            save(root / "development" / "validation-results.json", {})
            with self.assertRaisesRegex(ValueError, "G3"):
                evaluate(root, {}, None, None, None)

    def test_validation_sensitivity_and_controller_limits(self):
        parts = split(samples(), assign(groups()), set())
        val = [r for r in parts["validation"] if r["origin"] != "ai_agent"]
        table = validate(parts["train"], val, False)
        for row in table.values():
            decision = row["validation"]
            curve = decision["sensitivity"]["curve"]
            self.assertEqual(len(curve), 99)
            self.assertGreaterEqual(curve[0]["humanAlerts"], curve[-1]["humanAlerts"])
            point = next(x for x in curve if x["lowBelow"] == decision["lowBelow"])
            self.assertEqual(point["outsideBand"], row["coverage"][0] - row["ambiguous"])
            audit = row["controllerAudit"]
            self.assertEqual(audit["ai_agent"]["status"], "not_run")
            self.assertIsNone(audit["scripted_bot"]["familyRateRange"])
            self.assertNotIn("scripted_bot1", str(audit))
        with self.assertRaisesRegex(ValueError, "both classes"):
            validate(parts["train"], [r for r in val if r["origin"] == "human"], False)
