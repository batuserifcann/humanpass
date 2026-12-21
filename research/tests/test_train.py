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
