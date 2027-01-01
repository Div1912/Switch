"""Replays the dry spells in results.json against offers signed in advance. Offline, no keys: python3 offers.py"""
import json, os
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results.json")))
MOST, HOUR = .02, 3600
RISES = [("1 hour", HOUR), ("6 hours", 6 * HOUR), ("1 day", 24 * HOUR), ("1 week", 168 * HOUR)]

def spell(name):
    """Seconds dry, and the money that other people brought. Who takes out and puts back their own money lets nobody out."""
    s = D[name]
    return s["seconds_under_1pct"], sum(max(0, a["repaid"] + a["supplied"] - a["withdrew"]) for a in s["per_account"].values())

def discount(secs, rise):
    return MOST * min(1, secs / rise)

def rows():
    for name in ["yieldblox_2026-02-22_dry_run"] + [f"fixed_v2.1_spell{i}" for i in range(1, 11)]:
        secs, money = spell(name)
        yield name, secs, money, [discount(secs, r) for _, r in RISES]

if __name__ == "__main__":
    print("Offers of up to 2%. The discount when the spell ended, and what it was worth to whoever brought the money.")
    print("spell | minutes dry | money brought | " + " | ".join("2% in " + n for n, _ in RISES))
    for name, secs, money, ds in rows():
        print(f"{name} | {secs / 60:.1f} | ${money:,.2f} | " + " | ".join(f"{d:.2%} = ${d * money:,.2f}" for d in ds))
