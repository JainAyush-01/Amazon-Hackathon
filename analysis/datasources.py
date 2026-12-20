"""Cached downloads for the backtest.

Sources: the Iowa Environmental Mesonet archive of airport reports (METAR) and Open-Meteo's
archives of past forecasts (Previous Runs and Single Runs APIs). Responses are cached in ./data
(git-ignored), so reruns are instant and the services are not hit twice.
"""
import hashlib
import http.client
import json
import ssl
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

HEADERS = {"User-Agent": "raahrakshak-backtest/0.1"}
CACHE = Path(__file__).parent / "data"

# North Indian airports with usable METAR archives at IEM: ICAO code -> (city, lat, lon).
AIRPORTS = {
    "VIDP": ("Delhi", 28.57, 77.10),
    "VILK": ("Lucknow", 26.76, 80.89),
    "VIAR": ("Amritsar", 31.71, 74.80),
    "VEBN": ("Varanasi", 25.45, 82.86),
    "VEPT": ("Patna", 25.59, 85.09),
    "VIJP": ("Jaipur", 26.82, 75.81),
}


def _download_with_curl(url):
    # Some IEM servers send an incomplete certificate chain that Python's SSL cannot verify,
    # while curl on Windows uses the OS certificate store and completes the chain.
    result = subprocess.run(
        ["curl", "-sSfL", "--retry", "4", "--retry-delay", "10", "-A", HEADERS["User-Agent"], url],
        capture_output=True, text=True, encoding="utf-8",
    )
    if result.returncode != 0:
        raise SystemExit(f"Download failed: {url}\n{result.stderr.strip()}")
    return result.stdout


def download(url, attempts=4):
    for attempt in range(1, attempts + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=90) as resp:
                return resp.read().decode("utf-8")
        except urllib.error.HTTPError as exc:
            if exc.code != 429:  # IEM answers 429 when requests come too fast
                raise
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, ssl.SSLCertVerificationError):
                break
        except (http.client.IncompleteRead, TimeoutError, ConnectionError):
            pass
        if attempt < attempts:
            time.sleep(10 * attempt)
    return _download_with_curl(url)


def fetch(url, prefix):
    CACHE.mkdir(exist_ok=True)
    path = CACHE / f"{prefix}-{hashlib.sha1(url.encode()).hexdigest()[:12]}"
    if path.exists():
        return path.read_text(encoding="utf-8")
    body = download(url)
    path.write_text(body, encoding="utf-8")
    return body


def metar_archive(station, start, end, fields):
    """Routine and special airport reports as CSV text, times in IST. `end` is exclusive."""
    query = urllib.parse.urlencode([
        ("station", station), *[("data", field) for field in fields],
        ("year1", start.year), ("month1", start.month), ("day1", start.day),
        ("year2", end.year), ("month2", end.month), ("day2", end.day),
        ("tz", "Asia/Kolkata"), ("format", "onlycomma"), ("missing", "M"),
        ("report_type", 3), ("report_type", 4),
    ])
    return fetch(f"https://mesonet.agron.iastate.edu/cgi-bin/request/asos.py?{query}", f"metar-{station}")


def forecast_archive(lat, lon, start, end, variables, model=None):
    """Archived hourly forecasts in IST, `end` inclusive.

    Plain variable names hold the most recent run for each hour (up to a day ahead), which may have
    been published after that hour; names ending in `_previous_day1` hold the run from one day
    earlier. Missing values come back as None.
    """
    params = {
        "latitude": lat, "longitude": lon, "timezone": "Asia/Kolkata",
        "start_date": start.isoformat(), "end_date": end.isoformat(),
        "hourly": ",".join(variables),
    }
    if model:
        params["models"] = model
    url = f"https://previous-runs-api.open-meteo.com/v1/forecast?{urllib.parse.urlencode(params)}"
    return json.loads(fetch(url, f"forecast-{model or 'default'}"))["hourly"]


def model_run(lat, lon, model, run, variables, hours=24):
    """One archived model run, `run` being its start time in UTC; hourly values in IST.

    Returns None when Open-Meteo has not archived that run.
    """
    params = {
        "latitude": lat, "longitude": lon, "timezone": "Asia/Kolkata", "models": model,
        "run": run.strftime("%Y-%m-%dT%H:%M"), "forecast_hours": hours, "hourly": ",".join(variables),
    }
    url = f"https://single-runs-api.open-meteo.com/v1/forecast?{urllib.parse.urlencode(params)}"
    try:
        return json.loads(fetch(url, f"run-{model}"))["hourly"]
    except urllib.error.HTTPError as exc:
        if exc.code == 400:
            return None
        raise
