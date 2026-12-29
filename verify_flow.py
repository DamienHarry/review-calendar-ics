"""Optional independent check of the planner with Python 3.12 and NetworkX."""
from datetime import date, timedelta
from pathlib import Path
import json
from random import Random
import subprocess

import networkx as nx

ROOT = Path(__file__).resolve().parent
ONE_DAY = timedelta(days=1)


def make_sample(rand, i):
    start = date(2028, 2, 28) + rand.randint(-1800, 1800) * ONE_DAY
    n = rand.randint(1, 20)
    dates = [(start + k * ONE_DAY).isoformat() for k in range(n)]
    days_off = rand.sample(dates, rand.randint(0, n//2))
    rest = [d for d in dates if d not in days_off]
    return {
        "format": "review-plan/1",
        "from": dates[0], "through": dates[-1], "limit": rand.randint(1, 4),
        "days": rand.sample(range(1, 12), rand.randint(1, 5)),
        "flex": i % 8, "skipWeekends": bool(i % 2), "off": days_off,
        "exceptions": [{"date": d, "limit": rand.randint(0, 4)}
                       for d in rand.sample(rest, rand.randint(0, len(rest)//2))],
        "topics": [
            {"topic": f"Unit {k}", "studied": (start + rand.randint(-5, 5) * ONE_DAY).isoformat()}
            for k in range(rand.randint(1, 7))
        ],
    }


def model(config):
    when = date.fromisoformat(config["from"])
    stop = date.fromisoformat(config["through"])
    caps = {}
    overrides = {r["date"]: r["limit"] for r in config["exceptions"]}
    while when <= stop:
        off = when.isoformat() in config["off"] or (when.weekday() >= 5 and config["skipWeekends"])
        caps[when] = overrides.get(when.isoformat(), 0 if off else config["limit"])
        when += ONE_DAY
    events = []
    for i, topic in enumerate(config["topics"], 1):
        first = date.fromisoformat(topic["studied"])
        for delta in sorted(config["days"]):
            events.append((i, first, first + delta * ONE_DAY))
    return caps, events


def reference(caps, events, flex, optimize=False, allow_extra=False):
    # Build from Python civil dates. Represent each available place by its own
    # node and solve using NetworkX's preflow-push and network simplex.
    g = nx.DiGraph()
    g.add_nodes_from(["source", "sink"])
    topics = max(e[0] for e in events)
    for d, n in caps.items():
        if not n:
            continue
        for slot in range(topics if allow_extra else min(n, topics)):
            token = ("slot", d, slot)
            g.add_edge(d, token, capacity=1, weight=slot + 10**10 * int(slot >= n))
            g.add_edge(token, "sink", capacity=1)
    for k, (subject, studied, due) in enumerate(events, 1):
        g.add_edge("source", k, capacity=1)
        for d in caps:
            distance = abs((due-d).days)
            if not caps[d] or d <= studied or distance > flex:
                continue
            tag = (subject, d)
            g.add_edge(k, tag, capacity=1, weight=distance**2 * 100000)
            g.add_edge(tag, d, capacity=1)
    count = nx.maximum_flow_value(g, "source", "sink")
    if not optimize:
        return count, None
    g.nodes["source"]["demand"] = -count
    g.nodes["sink"]["demand"] = count
    cost, _ = nx.network_simplex(g)
    return count, cost


def check(config, result):
    caps, events = model(config)
    flex = config["flex"]
    summary = result["summary"]
    count, _ = reference(caps, events, flex)
    assert count == summary["assigned"] == len(events)-summary["short"]
    shift = summary["maxShift"]
    assert 0 <= shift <= flex
    if shift > 0:
        assert reference(caps, events, shift-1)[0] < count
    achieved, cost = reference(caps, events, shift, optimize=True)
    assert achieved == count
    assert (summary["squaredDays"], summary["pairs"]) == divmod(cost, 100000)
    load = {d: set() for d in caps}
    assert len(result["rows"]) == len(events)
    squares = used = 0
    last = {}
    for row, (subject, start, due) in zip(result["rows"], events):
        assert row["topic"] == subject and row["due"] == due.isoformat()
        if row["date"] is None:
            continue
        d = date.fromisoformat(row["date"])
        assert d > start and d in caps and subject not in load[d]
        assert d > last.get(subject, start)
        last[subject] = d
        delta = (d - due).days
        assert abs(delta) <= shift and row["shift"] == delta
        load[d].add(subject)
        squares += delta**2
        used += 1
    assert all(len(load[d]) <= caps[d] for d in caps)
    assert used == count and summary["squaredDays"] == squares
    assert summary["pairs"] == sum(len(s)*(len(s)-1)//2 for s in load.values())
    if count == len(events):
        assert result["proof"] is result["repair"] is result["widen"] is None
        return
    proof = result["proof"]
    subset = [events[i-1] for i in proof["tasks"]]
    bound = 0
    for d, slots in caps.items():
        eligible = {s for s, start, due in subset if d > start and abs((due-d).days) <= flex}
        bound += min(slots, len(eligible))
    assert len(subset)-bound == proof["short"] == len(events)-count
    assert proof["slots"] == bound
    more, price = reference(caps, events, flex, optimize=True, allow_extra=True)
    if more == len(events):
        assert sum(d["add"] for d in result["repair"]) == price // 10**10
    else:
        assert result["repair"] is None
    widened = result["widen"]
    if widened is None:
        assert reference(caps, events, 14)[0] < len(events)
    else:
        assert flex < widened <= 14
        assert reference(caps, events, widened)[0] == len(events)
        assert reference(caps, events, widened-1)[0] < len(events)


def main():
    if not __debug__:
        raise RuntimeError("Run Python without optimization flags")
    rand = Random(2090835)
    inputs = [make_sample(rand, i) for i in range(360)]
    script = """
const {solve} = require('./src/balance.cjs');
const plans = JSON.parse(require('node:fs').readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(plans.map(solve)));
"""
    raw = subprocess.check_output(["node", "-e", script], input=json.dumps(inputs).encode(), cwd=ROOT)
    outputs = json.loads(raw)
    assert len(inputs) == len(outputs)
    for i, (data, plan) in enumerate(zip(inputs, outputs)):
        try:
            check(data, plan)
        except Exception as err:
            raise AssertionError(f"Failed at sample {i}") from err
    total = sum(r["summary"]["reviews"] for r in outputs)
    shortage = sum(r["proof"] is not None for r in outputs)
    print(f"NetworkX {nx.__version__} · {len(inputs)} plans · {total} reviews · "
          f"{shortage} verified shortage proofs")
    print("OK · capacity, maximum displacement, squared shifts, load pairs and both remedies")


if __name__ == "__main__":
    main()
