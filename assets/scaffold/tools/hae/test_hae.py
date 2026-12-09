#!/usr/bin/env python3
"""Self-check for the block splitter. Run: python3 tools/hae/test_hae.py

The case that motivated it (21/09/2026): one 35-min continuous block at 8:41/km, which
the pace heuristic cut into three and undercounted by 0.74 km because single minutes
drifted past jogPaceMaxMinPerKm. From week 7 on the plan is continuous at ~8:30/km, so
this is the normal case, not an edge one.
"""
import os
import sys
from datetime import datetime, timedelta

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from hae import DEFAULTS, _covered_by_reviewed_run, analyze_run, pace_at_hr  # noqa: E402

START = datetime(2026, 9, 21, 6, 37)


def T(minute, sec=8):
    return (START + timedelta(minutes=minute, seconds=sec)).strftime("%Y-%m-%d %H:%M:%S -0300")


def _workout(with_activities):
    """10 min walk + 35 min jog, where 3 of the jogging minutes drift under 9:00/km."""
    km_walk, km_jog, km_slow = 0.075, 0.118, 0.105          # 13:20, 8:28 and 9:31 min/km
    dist, steps, hr = [], [], []
    for i in range(45):
        jog = i >= 10
        km = km_walk if not jog else (km_slow if i in (20, 27, 33) else km_jog)
        dist += [{"date": T(i, 25), "qty": km}]
        steps += [{"date": T(i, 25), "qty": 160.0 if jog else 115.0}]
        hr += [{"date": T(i, 0), "Avg": 145.0 if jog else 105.0,
                "Max": 156 if i == 30 else (148 if jog else 110)}]
    w = {"start": T(0), "walkingAndRunningDistance": dist, "stepCount": steps, "heartRateData": hr}
    if with_activities:
        w["activities"] = [
            {"index": 1, "start": T(0), "end": T(10), "duration": 600.0,
             "boundaryOrigin": "recordedActivity",
             "metrics": {"distance": {"qty": 750.0}, "heartRateMaximum": {"qty": 110}}},
            {"index": 2, "start": T(10), "end": T(45),
             "duration": 2100.0, "boundaryOrigin": "recordedActivity",
             "metrics": {"distance": {"qty": 4034.0}, "heartRateMaximum": {"qty": 156}}},
        ]
    return w


def main():
    loose = analyze_run(_workout(False), DEFAULTS)
    assert len(loose["blocks"]) == 4, f"fixture should split without activities: {loose['blocks']}"

    w = analyze_run(_workout(True), DEFAULTS)
    assert len(w["blocks"]) == 1, f"the continuous block was split: {w['blocks']}"
    assert w["jogMin"] == 35, w["jogMin"]
    assert abs(w["jogKm"] - 4.03) < 0.01, w["jogKm"]
    assert abs(w["jogPace"] - 8.68) < 0.02, w["jogPace"]          # 35 min / 4.034 km
    assert w["blocks"][0]["maxHr"] == 156, w["blocks"][0]         # the walk's 110 stays out
    assert w["cadenceApple"] == 160.0, w["cadenceApple"]          # walking minutes stay out

    # A workout with no recorded segments must keep using the pace heuristic.
    assert analyze_run({**_workout(True), "activities": []}, DEFAULTS)["blocks"] == loose["blocks"]
    # 12/10/2026: the watch split one run into 10 + 61 min, /session merged them into one
    # reviewed 71-min entry, and the next sync re-added both halves as pending.
    merged = [{"date": "2026-10-12", "type": "run", "km": 8.71, "minutes": 71}]
    for half in ({"minutes": 10, "km": 0.9}, {"minutes": 61, "km": 7.81}):
        assert _covered_by_reviewed_run(merged, {"date": "2026-10-12", "type": "run", **half})
    assert not _covered_by_reviewed_run([{**merged[0], "pendingReport": True}],
                                        {"date": "2026-10-12", "type": "run", "minutes": 61})
    assert not _covered_by_reviewed_run(merged, {"date": "2026-10-12", "type": "walk", "minutes": 30})
    # Pace at 150: steady minutes count, the HR ramp does not, and too few → None.
    # 3 min walking, then running: 10 min of HR climbing to 150, then 17 steady minutes.
    route = [{"timestamp": T(i, 30), "speed": 1.2 if i < 3 else (2.0 if i < 13 else 1000 / 60 / 8)}
             for i in range(30)]
    hr = [{"date": T(i, 0), "Avg": 100 if i < 3 else (120 + 3 * (i - 3) if i < 13 else 150.0)}
          for i in range(30)]
    assert pace_at_hr({"route": route, "heartRateData": hr}, DEFAULTS) == 8.0
    assert pace_at_hr({"route": route[:18], "heartRateData": hr[:18]}, DEFAULTS) is None
    print("ok")


if __name__ == "__main__":
    main()
