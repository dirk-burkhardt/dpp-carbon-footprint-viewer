"""Submodels of shells that were uploaded or loaded from a link, for the statistics.

Uploads and downloads are deleted after a few hours, the statistics should still count them. For every such shell
the detected templates of its submodels are kept (semantic ID, idShort, family, version), nothing else: no content,
no file, no address. The shell is identified by a hash of its id, so that loading it again does not count it twice.
The record is written to a JSON file (by default next to the uploads) and survives restarts.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
import tempfile
import threading
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any, Optional

from ..submodels.models import TemplateInfo

logger = logging.getLogger(__name__)

FILE_NAME = "submodel-statistics.json"
_FIELDS = {"semanticId", "idShort", "family", "name", "idta", "version", "parsing", "isTemplate"}


def shell_key(shell_id: str) -> str:
    return hashlib.sha256(shell_id.encode("utf-8")).hexdigest()


class SubmodelStatisticsStore:
    def __init__(self, path: Optional[Path], max_shells: int = 5_000) -> None:
        self.path = path
        self._max_shells = max_shells
        self._lock = threading.Lock()
        self._shells: dict[str, list[dict[str, Any]]] = self._read()

    def _read(self) -> dict[str, list[dict[str, Any]]]:
        if self.path is None or not self.path.is_file():
            return {}
        try:
            data = json.loads(self.path.read_text(encoding="utf-8"))
            shells = data.get("shells", {})
            return {k: v for k, v in shells.items() if isinstance(v, list)} if isinstance(shells, dict) else {}
        except (OSError, ValueError, AttributeError) as e:
            logger.warning("Statistik %s nicht lesbar (%s), beginne neu", self.path, e)
            return {}

    def _write(self) -> None:
        if self.path is None:
            return
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(
                "w", encoding="utf-8", dir=self.path.parent, prefix=".statistics-", delete=False
            ) as tmp:
                json.dump({"shells": self._shells}, tmp, ensure_ascii=False)
            os.replace(tmp.name, self.path)
        except OSError as e:
            logger.warning("Statistik %s nicht speicherbar (%s)", self.path, e)

    def record(self, shell_id: str, templates: Iterable[TemplateInfo]) -> None:
        entry = [t.model_dump(include=_FIELDS) for t in templates]
        key = shell_key(shell_id)
        with self._lock:
            if self._shells.get(key) == entry:
                return
            self._shells.pop(key, None)
            self._shells[key] = entry
            while len(self._shells) > self._max_shells:
                self._shells.pop(next(iter(self._shells)))
            self._write()

    def shells(self) -> dict[str, list[TemplateInfo]]:
        with self._lock:
            items = list(self._shells.items())
        result: dict[str, list[TemplateInfo]] = {}
        for key, entry in items:
            try:
                # The submodel id is not kept
                result[key] = [TemplateInfo(**{**t, "submodelId": None}) for t in entry]
            except (TypeError, ValueError):
                continue  # unreadable entry, e.g. edited by hand
        return result


def recorder(
    store: SubmodelStatisticsStore, templates: Callable[[str], list[TemplateInfo]]
) -> Callable[[list[str]], None]:
    """Callback for newly held hidden shells: records their templates; errors never disturb uploads/downloads."""

    def record(shell_ids: list[str]) -> None:
        for shell_id in shell_ids:
            try:
                store.record(shell_id, templates(shell_id))
            except Exception:
                logger.exception("Statistik für Shell nicht erfasst")

    return record
