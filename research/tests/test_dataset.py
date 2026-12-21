import unittest
from dataset import assign, disjoint, split, qc, join, FEATURES


def groups():
    return [
        dict(group=origin + str(i), origin=origin)
        for origin, n in (("human", 40), ("scripted_bot", 6), ("ai_agent", 3))
        for i in range(n)
    ]


def samples():
    # Deliberately artificial vectors for tests. No participant or agent measurements.
    result = []
    for i, (g, (origin, part)) in enumerate(assign(groups()).items()):
        d = (1200 if origin == "human" else 100) + i
        f = dict(zip(FEATURES, [d, 3 + i % 3, 0, 0]))
        t = dict(
            eligible=True,
            features=f,
            browser=dict(durationMs=d, clickCount=i),
            server=dict(
                requestCount=f["requestCount"], meanGapMs=d / 2, failedCount=0, duplicateCount=0
            ),
            burden=None,
        )
        result.append(
            dict(
                session="fixture" + str(i),
                origin=origin,
                group=g,
                phase="main",
                day=1,
                cost=0,
                tasks=[t] * 3,
                rejected=0,
                quality=dict(validBatches=3, batches=3, ordered=True, completedTasks=3, failures=0),
            )
        )
    return result


class Dataset(unittest.TestCase):
    def test_groups(self):
        mapping = assign(groups())
        self.assertEqual(mapping, assign(groups()[::-1]))
        parts = split(samples(), mapping, set())
        disjoint(*parts.values())
        self.assertEqual([len(p) for p in parts.values()], [28, 10, 11])
        for key in ("group", "session"):
            with self.assertRaises(ValueError):
                disjoint(parts["train"], [dict(parts["validation"][0], **{key: parts["train"][0][key]})])
        with self.assertRaises(ValueError):
            assign(groups() + groups()[:1])
        with self.assertRaises(ValueError):
            split(samples(), mapping, {"human0"})

    def test_qc(self):
        self.assertEqual(qc([])["ai_agent"]["status"], "not_run")
        rows = samples()
        self.assertEqual(qc(rows)["human"]["status"], "candidate")
        rows[0]["rejected"] = 100
        self.assertEqual(qc(rows)["human"]["status"], "blocked")

    def test_identity_and_labels(self):
        record = samples()[0]
        data = dict(schemaVersion=1, featureVersion="study-v1", featureNames=FEATURES, records=[record])
        link = dict(
            origin="human",
            session=record["session"],
            participantCode="p",
            verified=True,
            consentActive=True,
            visitDay=1,
            evidenceRef="r",
            phase="main",
        )
        self.assertEqual(join(data, [link])[0]["group"], "p")
        with self.assertRaises(ValueError):
            join(data, [dict(link, consentActive=False)])
        record["tasks"][0]["features"]["participantCode"] = 1
        with self.assertRaises(ValueError):
            join(data, [link])

    def test_opt_in_and_repeat_visits(self):
        from collection import summarize

        row = samples()[0]
        visits = [row, dict(row, session="next", day=2), dict(row, session="retry")]
        group = {"session": "next", "optIn": True, "browser": "webkit", "interaction": "keyboard"}
        result = summarize(visits, [group])
        self.assertEqual(
            (result["twoDays"], result["duplicateDays"], result["completedDayTasks"]), (1, 1, 6)
        )
        for change in ({"optIn": False}, {"name": "private"}, {"session": "unknown"}):
            with self.assertRaises(ValueError):
                summarize(visits, [dict(group, **change)])
