"""Check that the consent dialog of the user interface still covers what the code stores and requests.

Scans carbon-footprint-ui/src for browser storage keys, other storage APIs (cookies, sessionStorage, IndexedDB,
beacons) and addresses of external servers, and compares them with carbon-footprint-ui/privacy-inventory.json.

Exit code 0: everything is listed. Exit code 1: new or no longer used entries; then check the consent dialog
(src/components/layout/ConsentDialog.vue, src/lib/consent.ts), update the privacy policy if needed, raise
CONSENT_VERSION for changes in substance and update the inventory.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UI = ROOT / "carbon-footprint-ui"
INVENTORY = UI / "privacy-inventory.json"

STORAGE_PATTERNS = [
    re.compile(r"""storageRef\s*(?:<.*?>)?\(\s*['"]([^'"]+)['"]"""),
    re.compile(r"""localStorage\.(?:get|set|remove)Item\(\s*['"]([^'"]+)['"]"""),
    re.compile(r"""const\s+\w*(?:KEY|SPACE)\s*=\s*['"]([^'"]+)['"]"""),
]
OTHER_APIS = re.compile(r"\b(sessionStorage|indexedDB|document\.cookie|sendBeacon|serviceWorker|caches\.open)\b")
HOST = re.compile(r"https?://([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)")


def scan() -> tuple[set[str], set[str], set[str]]:
    storage: set[str] = set()
    apis: set[str] = set()
    hosts: set[str] = set()
    for path in sorted((UI / "src").rglob("*")):
        if path.suffix not in {".ts", ".tsx", ".vue"} or path.name.endswith(".d.ts"):
            continue
        text = path.read_text(encoding="utf-8")
        for pattern in STORAGE_PATTERNS:
            storage.update(pattern.findall(text))
        apis.update(OTHER_APIS.findall(text))
        hosts.update(HOST.findall(text))
    return storage, apis, hosts


def main() -> int:
    inventory = json.loads(INVENTORY.read_text(encoding="utf-8"))
    storage, apis, hosts = scan()
    known_hosts = set(inventory["externalServices"]) | set(inventory["notRequested"])
    problems = []
    for label, found, known in [
        ("browser storage", storage, set(inventory["storage"])),
        ("storage API", apis, set(inventory.get("otherStorageApis", {}))),
        ("external address", hosts, known_hosts),
    ]:
        problems += [f"new {label}: {item}" for item in sorted(found - known)]
        problems += [f"no longer used {label}: {item}" for item in sorted(known - found)]
    consent = (UI / "src" / "lib" / "consent.ts").read_text(encoding="utf-8")
    version = re.search(r"CONSENT_VERSION\s*=\s*(\d+)", consent)
    if not version or int(version.group(1)) != inventory["consentVersion"]:
        problems.append("consentVersion in the inventory differs from CONSENT_VERSION in consent.ts")
    for problem in problems:
        print(problem)
    if problems:
        print("Check the consent dialog and the privacy policy, then update privacy-inventory.json.")
        return 1
    print("Consent dialog covers all known storage keys and external services.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
