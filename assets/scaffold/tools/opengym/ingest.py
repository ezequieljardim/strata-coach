#!/usr/bin/env python3
"""Loads finished strength workouts from an openGym backup into the athlete's folder.

    python3 tools/opengym/ingest.py --athlete <slug> path/to/opengym-backup-YYYY-MM-DD.json

The backup is what openGym writes from Settings → Data & backup → export (one JSON with the
whole app state). Only `workouts` is read: body weight, birth year, settings and the rest of the
backup never reach the repo.

Writes athletes/<slug>/strength.json, one entry per workout keyed by openGym's id, so
running it again with a newer backup adds the new workouts and refreshes the old ones without
duplicating. Fields written by hand on an entry (`notes`, `bands`, `tests`) are kept across runs.
The dashboard reads this file: the Strength tab, the ✓ on strength days and the alerts.

What openGym does not record: which band was used (band sets come with w = 0). That goes in
`bands`, by hand, from what the athlete reports.
"""
import argparse, datetime as dt, json, os, sys
from zoneinfo import ZoneInfo

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from athlete import cycle_of, load, require_schema, resolve, save_json

# openGym catalog ids → label. Only labels: an id missing here shows up as the id itself.
# Custom exercises carry their own name in the backup (customEx / muscleSnapshot).
CATALOG = {
    "0662": "Flexiones", "0293": "Remo inclinado con mancuernas", "0426": "Press de hombros",
    "1503": "Pull-apart con banda", "3896": "Remo sentado con banda", "0129": "Fondos en banco",
    "0294": "Curl de bíceps", "0463": "Plancha frontal", "0276": "Dead bug",
    "1373": "Gemelo excéntrico", "10859": "Elevación de tibial anterior",
    "10294": "Caminata en talones", "1377": "Elongación de gemelo", "2290": "Sentadilla búlgara",
    "1757": "Peso muerto rumano a una pierna", "9409": "Elevación de sóleo",
    "0715": "Plancha lateral", "3714": "Equilibrio en una pierna",
    "5205": "Press de hombros con aro", "1965": "Elongación de fascia plantar",
    "2104": "Elongación de sóleo / Aquiles", "4462": "Pelota en la planta",
    "4687": "Curl de bíceps con aro", "6744": "Caminata lateral con mini banda",
    "3712": "Elevación de talón con inversión (tibial posterior)",
}


def label(ex_id, entry, custom):
    snap = entry.get("muscleSnapshot") or {}
    return snap.get("n") or custom.get(ex_id) or CATALOG.get(ex_id) or ex_id


def convert(w, tz, custom, a):
    start = dt.datetime.fromtimestamp(w["start"] / 1000, tz)
    end = dt.datetime.fromtimestamp(w["end"] / 1000, tz) if w.get("end") else None
    cycle, week = cycle_of(a, w["d"])
    exercises = []
    for e in w.get("entries", []):
        sets = []
        for s in e.get("sets", []):
            if not s.get("done"):
                continue
            out = {"sec": s["sec"]} if "sec" in s else {"reps": s.get("r")}
            if s.get("w"):
                out["kg"] = s["w"]
            sets.append(out)
        planned = e.get("planned") or {}
        exercises.append({"id": e["id"], "name": label(e["id"], e, custom),
                          "planned": planned, "sets": sets})
    hr = w.get("hr") or {}
    return {
        "id": w["id"], "date": w["d"], "cycle": cycle, "week": week, "name": w.get("name"),
        "start": start.strftime("%H:%M"), "minutes": round((end - start).seconds / 60) if end else None,
        "avgHr": hr.get("avg"), "maxHr": hr.get("max"),
        "exercises": exercises,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--athlete")
    ap.add_argument("backup")
    args = ap.parse_args()
    a = resolve(args.athlete)
    require_schema(a)
    tz = ZoneInfo(load(a, "config").get("locale", {}).get("tz", "UTC"))
    with open(args.backup) as f:
        b = json.load(f)
    b = b.get("state", b)  # a self-hosted server's GET /api/token/data wraps the same state
    if "workouts" not in b:
        sys.exit(f"{args.backup}: no `workouts`, is this an openGym backup?")
    custom = {c["id"]: c["n"] for c in b.get("customEx", [])}

    path = a.path("strength")
    old = {}
    if os.path.exists(path):
        with open(path) as f:
            old = {w["id"]: w for w in json.load(f)["workouts"]}
    added = updated = 0
    for w in b["workouts"]:
        if not w.get("end"):
            continue  # still in progress when the backup was taken
        new = convert(w, tz, custom, a)
        prev = old.get(new["id"])
        for k in ("notes", "bands", "tests"):
            if prev and k in prev:
                new[k] = prev[k]
        if prev is None:
            added += 1
        elif prev != new:
            updated += 1
        old[new["id"]] = new
    out = sorted(old.values(), key=lambda w: (w["date"], w["start"]))
    save_json(path, {"workouts": out})
    print(f"athletes/{a.slug}/strength.json: {len(out)} workouts "
          f"({added} new, {updated} updated)")


if __name__ == "__main__":
    main()
