#!/usr/bin/env python3
"""Build the blocked-range file from DB-IP IP to City Lite.

Source dataset: DB-IP IP to City Lite (https://db-ip.com/db/lite.php)
License: Creative Commons Attribution 4.0 International (CC BY 4.0)
Attribution: IP Geolocation by DB-IP (https://db-ip.com)

The input CSV is not committed. Pass its path (plain or gzip). The output is a
gzip of the blocked ranges only, in the compact text format read by
src/compliance/geo.ts. Keep the region rules in sync with isBlockedLocation().

Usage:
  python3 scripts/build-blocked-ranges.py /tmp/dbip-city-lite.csv.gz data/blocked-ranges.txt.gz
"""

import csv
import gzip
import ipaddress
import sys

UA_MARKERS = (
    "crimea",
    "sebastopol",
    "sevastopol",
    "donetsk",
    "donetska",
    "luhansk",
    "lugansk",
    "luhanska",
)


def blocked(country: str, state: str) -> bool:
    code = country.strip().upper()
    name = state.strip().lower()
    if code in {"CU", "IR", "KP"}:
        return True
    if code == "US" and name in {"california", "new york"}:
        return True
    if code == "UA" and any(marker in name for marker in UA_MARKERS):
        return True
    return False


def merge(ranges: list[tuple[int, int]]) -> list[list[int]]:
    ranges.sort()
    out: list[list[int]] = []
    for start, end in ranges:
        if not out or start > out[-1][1] + 1:
            out.append([start, end])
        else:
            out[-1][1] = max(out[-1][1], end)
    return out


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: build-blocked-ranges.py INPUT.csv[.gz] OUTPUT.txt.gz")
    src, dest = sys.argv[1], sys.argv[2]
    opener = gzip.open if src.endswith(".gz") else open
    v4: list[tuple[int, int]] = []
    v6: list[tuple[int, int]] = []
    samples: dict[str, str] = {}
    with opener(src, "rt", newline="") as handle:
        for row in csv.reader(handle):
            if len(row) < 5 or not blocked(row[3], row[4]):
                continue
            try:
                start = ipaddress.ip_address(row[0])
                end = ipaddress.ip_address(row[1])
            except ValueError:
                continue
            if start.version != end.version:
                continue
            # City Lite IPv6 rows for US states and UA oblasts include large anycast
            # prefixes (for example Cloudflare ranges labeled Donetsk or Crimea).
            # Country embargoes keep IPv6. Subnational blocks are IPv4 only.
            if start.version == 6 and row[3].strip().upper() not in {"CU", "IR", "KP"}:
                continue
            key = f"{row[3]}|{row[4]}"
            samples.setdefault(key, row[0])
            bucket = v4 if start.version == 4 else v6
            bucket.append((int(start), int(end)))

    v4m = merge(v4)
    v6m = merge(v6)
    lines = [
        "# DB-IP IP to City Lite, November 2026",
        "# License: CC BY 4.0",
        "# Source: https://db-ip.com/db/lite.php",
        "# Attribution: IP Geolocation by DB-IP https://db-ip.com",
        "# Blocked: California, New York, CU, IR, KP, Sevastopol, Donetsk, Luhansk",
        "# Subnational rows are IPv4 only. CU, IR, and KP include IPv6.",
    ]
    for start, end in v4m:
        lines.append(f"4 {start:08x} {end:08x}")
    for start, end in v6m:
        lines.append(f"6 {start:032x} {end:032x}")
    raw = ("\n".join(lines) + "\n").encode()
    with gzip.open(dest, "wb", compresslevel=9) as out:
        out.write(raw)
    print(f"v4 {len(v4m)} v6 {len(v6m)} bytes {len(raw)} gz written {dest}")
    for key in sorted(samples):
        if key.startswith("UA|") or key in {"US|California", "US|New York", "CU|Havana", "IR|Tehran", "KP|Pyongyang"}:
            print(f"sample {key} {samples[key]}")


if __name__ == "__main__":
    main()
