"""Count all human visits, with an optional separately consented quality table."""

import json
import sys
from collections import Counter, defaultdict
from dataset import join, load, require


def summarize(rows, metadata):
    visits = {r["session"]: r for r in rows if r["origin"] == "human"}
    extra = {m["session"]: m for m in metadata}
    require(len(extra) == len(metadata) and set(extra) <= set(visits), "unmatched visit")
    by_person = defaultdict(set)
    cells = Counter()
    duplicate_days = 0
    seen = set()
    for sid, row in visits.items():
        key = (row["group"], row["day"])
        duplicate_days += int(key in seen)
        seen.add(key)
        days = by_person[row["group"]]
        if row["quality"]["ordered"] and row["quality"]["completedTasks"] == 3:
            days.add(row["day"])
        if sid not in extra:
            cells["undeclared"] += 1
            continue
        m = extra[sid]
        require(
            set(m) == {"session", "optIn", "browser", "interaction"}
            and m["optIn"] is True
            and m["browser"] in ("chromium", "firefox", "webkit", "other")
            and m["interaction"] in ("keyboard", "touch", "pointer", "mixed"),
            "unapproved quality fields",
        )
        cells[m["browser"] + "/" + m["interaction"]] += 1
    return dict(
        visits=len(visits),
        participants=len(by_person),
        twoDays=sum(len(d) == 2 for d in by_person.values()),
        duplicateDays=duplicate_days,
        completedDayTasks=sum(3 * len(d) for d in by_person.values()),
        qualityGroups=dict(cells),
    )


if __name__ == "__main__":
    snapshot, links, metadata = sys.argv[1:]
    raw = load(snapshot)
    require(raw["source"] in ("pilot", "main"), "invalid collection phase")
    print(json.dumps(summarize(join(raw, load(links)), load(metadata)), sort_keys=True))
