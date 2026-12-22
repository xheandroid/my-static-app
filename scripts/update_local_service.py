#!/usr/bin/env python3
"""Fetch Glen Rock borough calendar events and write local-service.json.

The borough calendar (Joomla DP Calendar) serves expanded event
occurrences from a plain GET endpoint -- no session or token needed:

  https://glenrocknj.net/index.php?option=com_dpcalendar&view=events
      &format=raw&limit=0&Itemid=<id>
      &list[start-date]=YYYY-MM-DD&list[end-date]=YYYY-MM-DD
      &filter[calendars][]=<id>...

`list[end-date]` is exclusive. The calendar IDs are not hardcoded:
each run first fetches the resident calendar page and reads the IDs
checked by default there (and the page's Itemid) from its DP Calendar
configuration, then passes them as `filter[calendars][]` parameters.

The site is static and the endpoint sends no CORS headers (and the
borough WAF challenges datacenter fetchers), so this script runs on a
schedule via GitHub Actions and commits the result; app.js then reads
the same-origin JSON and picks the events for today, tomorrow and the
day after tomorrow in America/New_York.

The fetch window starts two days before today and extends about two
weeks ahead, so the JSON stays useful for the current three days even
if a scheduled run is delayed or fails.
"""

import json
import re
import sys
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover
    ZoneInfo = None

CALENDAR_PAGE_URL = "https://glenrocknj.net/resident/calendar"
ENDPOINT = "https://glenrocknj.net/index.php"
BASE = "https://glenrocknj.net/"
WINDOW_BEFORE_DAYS = 2
WINDOW_AFTER_DAYS = 17  # end-exclusive, relative to today
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


def today_new_york() -> date:
    if ZoneInfo is None:
        return date.today()
    from datetime import datetime

    return datetime.now(ZoneInfo("America/New_York")).date()


def fetch_calendar_config() -> tuple:
    """Read the default calendar IDs and Itemid from the calendar page.

    The page embeds its DP Calendar configuration as JSON, including
    ``"calendarIds":[...]`` (the calendars checked by default) and a
    ``requestUrlRoot`` such as
    ``"view=events&format=raw&limit=0&Itemid=<id>"``. Raises if either
    cannot be found, so a markup change fails the run loudly instead
    of silently querying with stale assumptions.
    """
    request = urllib.request.Request(
        CALENDAR_PAGE_URL,
        headers={"User-Agent": USER_AGENT, "Accept": "text/html"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        html = response.read().decode("utf-8", errors="ignore")
    if "One moment, please" in html[:2000]:
        raise RuntimeError("calendar page returned a bot-check page")

    ids_match = re.search(r'"calendarIds"\s*:\s*\[([0-9,\s]+)\]', html)
    if not ids_match:
        raise RuntimeError("calendarIds not found on the calendar page")
    calendar_ids = [int(cid) for cid in ids_match.group(1).split(",") if cid.strip()]

    root_match = re.search(r'"requestUrlRoot"\s*:\s*"([^"]+)"', html)
    itemid_match = (
        re.search(r"Itemid=(\d+)", root_match.group(1)) if root_match else None
    )
    if not calendar_ids or not itemid_match:
        raise RuntimeError("calendar configuration incomplete on the calendar page")
    return calendar_ids, itemid_match.group(1)


def fetch_events(
    window_start: date, window_end: date, calendar_ids: list, itemid: str
) -> list:
    params = [
        ("option", "com_dpcalendar"),
        ("view", "events"),
        ("format", "raw"),
        ("limit", "0"),
        ("Itemid", itemid),
        ("list[start-date]", window_start.isoformat()),
        ("list[end-date]", window_end.isoformat()),
    ]
    params += [("filter[calendars][]", str(cid)) for cid in calendar_ids]
    url = ENDPOINT + "?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        body = response.read().decode("utf-8")
    data = json.loads(body)  # raises if the WAF returned a challenge page
    if not data.get("success"):
        raise RuntimeError(f"events endpoint did not succeed: {str(data)[:200]}")
    return data["data"]["events"]


def normalize(events: list) -> list:
    normalized = []
    for event in events:
        title = (event.get("title") or "").strip()
        start = event.get("start") or ""
        url = event.get("url") or ""
        if not title or not start or not url:
            continue
        normalized.append(
            {
                "title": title,
                "start": start,
                "end": event.get("end"),
                "allDay": bool(event.get("allDay")),
                "url": urllib.parse.urljoin(BASE, url),
            }
        )
    normalized.sort(key=lambda e: (e["start"], e["title"]))
    return normalized


def main() -> int:
    today = today_new_york()
    window_start = today - timedelta(days=WINDOW_BEFORE_DAYS)
    window_end = today + timedelta(days=WINDOW_AFTER_DAYS)

    calendar_ids, itemid = fetch_calendar_config()
    print(f"Calendar page config: {len(calendar_ids)} calendars, Itemid {itemid}")
    events = normalize(
        fetch_events(window_start, window_end, calendar_ids, itemid)
    )
    if not events:
        print("No events returned; refusing to overwrite local-service.json")
        return 1

    payload = {
        "source": "https://glenrocknj.net/resident/calendar",
        "generatedAt": date.today().isoformat(),
        "windowStart": window_start.isoformat(),
        "windowEnd": window_end.isoformat(),  # exclusive
        "events": events,
    }
    out_path = Path(__file__).resolve().parent.parent / "local-service.json"
    out_path.write_text(
        json.dumps(payload, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(events)} events to {out_path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
