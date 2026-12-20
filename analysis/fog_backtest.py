"""Morning fog backtest: airport visibility reports vs archived visibility forecasts.

For each school-run window (05:00-08:59 IST) it compares the lowest visibility an airport reported
with what the models forecast for those hours. Forecasts come from archives, so there is no
hindsight, in two groups:
  - the freshest run for each hour: an upper bound, because those runs are published hours late;
  - what a dispatcher actually has: the ECMWF run published by 5 AM (started 17:30 IST the day
    before), the one published by 6 PM the day before (started 11:30 IST), and the UK Met Office
    day-ahead run.
Most rules score one signal on its own, with RaahRakshak's rules v2 applied to the forecast. A
persistence baseline expects fog this morning if the airport reported it yesterday morning.

The RaahRakshak rows add what the board also has by 5 AM: the airport's latest reading from
04:01-04:59, scored with rules v2. That reading comes from the same airport as the truth, so these
rows are optimistic for routes up to 25 km away. Attendant reports cannot be replayed from archives.

Example:
    python fog_backtest.py --start 2025-12-01 --end 2026-01-31
"""
import argparse
import csv
import datetime as dt
import io
import statistics

from datasources import AIRPORTS, forecast_archive, metar_archive, model_run

WINDOW_HOURS = range(5, 9)
FOG_CODES = {45, 48}
EVENT_LIMITS = (200, 500)  # IMD fog classes: dense below 200 m, moderate below 500 m
RUN_BY_5AM = 12  # UTC start hour; ECMWF's 9 km run is published about 6.5 hours after it starts
RUN_BY_6PM = 6
HIGH = 60
MODERATE = 30

RULES = {
    "Freshest run (upper bound, published too late)": None,
    "  ECMWF: visibility under 1,000 m": lambda s, limit: s["ecmwf"] < 1000,
    "  ECMWF: fog weather code 45/48": lambda s, limit: s["fog_code"],
    "  GFS: visibility under 1,000 m": lambda s, limit: s["gfs"] < 1000,
    "  UK Met Office: visibility under 1,000 m": lambda s, limit: s["ukmo"] < 1000,
    "What a dispatcher actually has": None,
    "  RaahRakshak by 5 AM, forecast + airport: MODERATE+": lambda s, limit: s["board_5am"] >= MODERATE,
    "  RaahRakshak by 5 AM, forecast + airport: HIGH": lambda s, limit: s["board_5am"] >= HIGH,
    "  Forecast alone, rules v2 HIGH, run by 5 AM": lambda s, limit: s["score_5am"] >= HIGH,
    "  Forecast alone, rules v2 MODERATE+, run by 5 AM": lambda s, limit: s["score_5am"] >= MODERATE,
    "  Forecast alone, rules v2 HIGH, run by 6 PM before": lambda s, limit: s["score_6pm"] >= HIGH,
    "  UK Met Office day-ahead: under 1,000 m": lambda s, limit: s["ukmo_day1"] < 1000,
    "  Persistence: same fog yesterday morning": lambda s, limit: s["yesterday"] is not None and s["yesterday"] < limit,
    "  5 AM forecast HIGH, or same fog yesterday": lambda s, limit: s["score_5am"] >= HIGH or (
        s["yesterday"] is not None and s["yesterday"] < limit),
}


def to_metres(miles):
    # IEM stores the metric METAR visibility in statute miles; rounding to 50 m recovers the report.
    return round(float(miles) * 1609.344 / 50) * 50


def airport_mornings(station, start, end):
    """Per morning: the lowest visibility reported in the window (with at least four reports), and the
    latest reading from the hour before it that is under 60 minutes old at 05:00."""
    text = metar_archive(station, start, end + dt.timedelta(days=1), ["vsby"])
    window, before = {}, {}
    for row in csv.DictReader(io.StringIO(text)):
        if row["vsby"] in ("", "M"):
            continue
        t = dt.datetime.strptime(row["valid"], "%Y-%m-%d %H:%M")
        metres = to_metres(row["vsby"])
        if t.hour in WINDOW_HOURS:
            window.setdefault(t.date(), []).append(metres)
        elif t.hour == WINDOW_HOURS.start - 1 and t.minute > 0:
            before.setdefault(t.date(), []).append((t, metres))
    observed = {day: min(values) for day, values in window.items() if len(values) >= 4}
    return observed, {day: max(readings)[1] for day, readings in before.items()}


def forecast_points(visibility):
    """Rules v2 points for forecast visibility (packages/shared/src/risk-engine.ts)."""
    if visibility < 1000:
        return 70
    if visibility < 3000:
        return 40
    if visibility < 5000:
        return 15
    return 0


def airport_points(visibility):
    """Rules v2 points for the nearest airport's reading; no reading scores nothing."""
    if visibility is None:
        return 0
    if visibility < 200:
        return 40
    if visibility < 500:
        return 25
    if visibility < 1000:
        return 10
    return 0


def in_window(stamp, day=None):
    t = dt.datetime.fromisoformat(stamp)
    return t.hour in WINDOW_HOURS and (day is None or t.date() == day), t.date()


def archived_mornings(lat, lon, start, end):
    """Lowest freshest-run visibility per source, plus the fog-code flag, for each morning."""
    ecmwf = forecast_archive(lat, lon, start, end, ["visibility", "weather_code"])
    gfs = forecast_archive(lat, lon, start, end, ["visibility"], "gfs_global")
    ukmo = forecast_archive(lat, lon, start, end, ["visibility", "visibility_previous_day1"], "ukmo_seamless")
    series = {
        "ecmwf": (ecmwf, "visibility"),
        "gfs": (gfs, "visibility"),
        "ukmo": (ukmo, "visibility"),
        "ukmo_day1": (ukmo, "visibility_previous_day1"),
        "code": (ecmwf, "weather_code"),
    }
    mornings = {}
    for name, (hourly, variable) in series.items():
        for stamp, value in zip(hourly["time"], hourly[variable]):
            inside, day = in_window(stamp)
            if not inside or value is None:
                continue
            values = mornings.setdefault(day, {})
            if name == "code":
                values["fog_code"] = values.get("fog_code", False) or value in FOG_CODES
            else:
                values[name] = min(value, values.get(name, float("inf")))
    return mornings


def run_score(lat, lon, day, start_hour_utc):
    """Highest rules v2 forecast score in the morning window, from the ECMWF run that started the day before."""
    run = dt.datetime.combine(day - dt.timedelta(days=1), dt.time(start_hour_utc))
    hourly = model_run(lat, lon, "ecmwf_ifs", run, ["visibility"])
    if hourly is None:
        return None
    scores = [forecast_points(vis) for stamp, vis in zip(hourly["time"], hourly["visibility"])
              if in_window(stamp, day)[0] and vis is not None]
    return max(scores) if scores else None


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--start", type=dt.date.fromisoformat, required=True)
    parser.add_argument("--end", type=dt.date.fromisoformat, required=True)
    parser.add_argument("--stations", nargs="+", default=list(AIRPORTS), choices=list(AIRPORTS))
    args = parser.parse_args()

    required = {"ecmwf", "gfs", "ukmo", "ukmo_day1", "fog_code"}
    samples = []
    print("station          mornings  dense (<200 m)  moderate or worse (<500 m)  no forecast")
    for station in args.stations:
        city, lat, lon = AIRPORTS[station]
        observed, before = airport_mornings(station, args.start, args.end)
        archived = archived_mornings(lat, lon, args.start, args.end)
        days = sorted(d for d in observed if args.start <= d <= args.end)
        usable = []
        for day in days:
            if not required <= archived.get(day, {}).keys():
                continue
            score_5am = run_score(lat, lon, day, RUN_BY_5AM)
            score_6pm = run_score(lat, lon, day, RUN_BY_6PM)
            if score_5am is None or score_6pm is None:
                continue
            usable.append(day)
            samples.append({"observed": observed[day], "yesterday": observed.get(day - dt.timedelta(days=1)),
                            "score_5am": score_5am, "score_6pm": score_6pm,
                            "board_5am": min(100, score_5am + airport_points(before.get(day))), **archived[day]})
        dense = sum(observed[d] < 200 for d in usable)
        moderate = sum(observed[d] < 500 for d in usable)
        print(f"{station} {city:11} {len(usable):8}  {dense:14}  {moderate:26}  {len(days) - len(usable):11}")
    if not samples:
        raise SystemExit("No mornings with both observations and forecasts.")

    for limit in EVENT_LIMITS:
        events = sum(s["observed"] < limit for s in samples)
        print(f"\nEvent: lowest observed visibility under {limit} m, 05:00-08:59 IST "
              f"({events} of {len(samples)} mornings)")
        print(f"{'rule':52} fired  caught  missed  false alarms")
        for name, rule in RULES.items():
            if rule is None:
                print(name)
                continue
            fired = [s for s in samples if rule(s, limit)]
            caught = sum(s["observed"] < limit for s in fired)
            print(f"{name:52} {len(fired):5}  {caught:6}  {events - caught:6}  {len(fired) - caught:12}")

    dense = [s for s in samples if s["observed"] < 200]
    if dense:
        medians = {k: statistics.median(s[k] for s in dense) for k in ("ecmwf", "gfs", "ukmo")}
        print(f"\nOn the {len(dense)} dense-fog mornings, the median lowest freshest-run forecast was "
              f"ECMWF {medians['ecmwf']:,.0f} m, GFS {medians['gfs']:,.0f} m, "
              f"UK Met Office {medians['ukmo']:,.0f} m (observed: under 200 m).")
        unflagged = sum(s["board_5am"] < MODERATE for s in dense)
        print(f"On {unflagged} of them RaahRakshak had nothing flagged by 5 AM; attendant reports are for those.")


if __name__ == "__main__":
    main()
