"""Third-party software and data used by the API, for the licenses page of the user interface."""

from __future__ import annotations

import importlib.metadata as metadata
import re
from email.message import Message
from functools import lru_cache
from typing import Any, cast

from fastapi import APIRouter

from ...estimates.data import all_sources

router = APIRouter(tags=["Health"])

_DISTRIBUTION = "carbon-footprint-api"
_LICENSE_FILE = re.compile(r"^(licen[cs]e|copying|notice|authors)([.-].*)?$", re.IGNORECASE)
_NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]*")
_EXTRAS = re.compile(r"\[([^\]]+)\]")
_EXTRA_MARKER = re.compile(r"""extra\s*==\s*['"]([^'"]+)['"]""")


def _normalize(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name).lower()


def _meta(dist: metadata.Distribution) -> Message:
    # The metadata object is an email message; the protocol type of importlib lacks get()
    return cast(Message, dist.metadata)


def _license(dist: metadata.Distribution) -> str:
    meta = _meta(dist)
    expression = meta.get("License-Expression")
    if expression:
        return str(expression)
    text = (meta.get("License") or "").strip()
    if text and "\n" not in text and len(text) < 80:
        return text
    classifiers = [c.split(" :: ")[-1] for c in meta.get_all("Classifier") or [] if c.startswith("License ::")]
    return ", ".join(classifiers) or "see license text"


_URL_LABELS = ("homepage", "home", "source", "source code", "repository", "github", "documentation")


def _homepage(dist: metadata.Distribution) -> str | None:
    urls = {}
    for entry in _meta(dist).get_all("Project-URL") or []:
        label, _, url = entry.partition(",")
        urls[label.strip().lower()] = url.strip()
    for label in _URL_LABELS:
        if label in urls:
            return urls[label]
    return _meta(dist).get("Home-page") or next(iter(urls.values()), None)


def _texts(dist: metadata.Distribution) -> list[str]:
    texts = []
    for file in dist.files or []:
        if _LICENSE_FILE.match(file.name) and ".dist-info" in str(file):
            try:
                texts.append(file.read_text(encoding="utf-8").strip())
            except (OSError, UnicodeDecodeError):
                continue
    return texts


@lru_cache(maxsize=1)
def installed_packages() -> list[dict[str, Any]]:
    """All installed distributions the API depends on, following the requirements (and requested extras)."""
    found: dict[str, dict[str, Any]] = {}
    pending: list[tuple[str, set[str]]] = [(_DISTRIBUTION, set())]
    while pending:
        name, extras = pending.pop()
        key = _normalize(name)
        try:
            dist = metadata.distribution(name)
        except metadata.PackageNotFoundError:
            continue  # optional on this platform
        if key in found:
            continue
        if key != _normalize(_DISTRIBUTION):
            found[key] = {
                "name": _meta(dist)["Name"],
                "version": dist.version,
                "license": _license(dist),
                "url": _homepage(dist),
                "texts": _texts(dist),
            }
        else:
            found[key] = {}
        for requirement in dist.requires or []:
            marker = _EXTRA_MARKER.search(requirement)
            if marker and marker.group(1) not in extras:
                continue  # dev and test dependencies are not part of the running API
            match = _NAME.match(requirement)
            if match:
                wanted = _EXTRAS.search(requirement.split(";")[0])
                pending.append((match.group(0), set(wanted.group(1).replace(" ", "").split(",")) if wanted else set()))
    packages = [entry for entry in found.values() if entry]
    return sorted(packages, key=lambda entry: entry["name"].lower())


@router.get("/api/licenses", description="Third-party packages and data sources used by the API, with licenses")
def licenses() -> dict[str, Any]:
    sources = [
        {key: source.get(key) for key in ("title", "publisher", "edition", "license", "url")}
        for source_id, source in all_sources().items()
        if source_id != "dppviewer"  # own assumptions, no third-party data
    ]
    return {"packages": installed_packages(), "dataSources": sources}
