"""Fachliche Sicht auf die Shells: erkannte Templates, Carbon Footprint, Typenschild und Produktbaum."""

from __future__ import annotations

from typing import Any, Optional

from ..aas.model import AasObject
from ..estimates import EstimateParameters, estimate
from ..repository import AssetRepository
from ..submodels import (
    Hierarchy,
    Semantics,
    catalog,
    derive_indicators,
    detect,
    parse_carbon_footprint,
    parse_handover_documentation,
    parse_hierarchy,
    parse_maintenance_instructions,
    parse_nameplate,
    parse_technical_data,
    summarize,
)
from ..submodels.hierarchy import bulk_count
from ..submodels.models import (
    CarbonFootprintResult,
    Estimates,
    HandoverDocumentation,
    Indicators,
    LangText,
    MaintenanceInstructions,
    Nameplate,
    ProductDetails,
    ProductNode,
    ProductTree,
    TechnicalData,
    TemplateInfo,
)
from .statistics import shell_key

MAX_DEPTH = 64

# Kinder je globalAssetId: (Entity des Kindes, Relation)
Connections = dict[str, list[tuple[AasObject, AasObject]]]


class ProductService:
    def __init__(self, repository: AssetRepository) -> None:
        self._repo = repository

    def _submodels(self, shell_id: str) -> list[AasObject]:
        shell = self._repo.get_shell(shell_id)
        if shell is None:
            return []
        ids = self._repo.available_submodel_ids(shell["id"]) or []
        return [sm for sm in (self._repo.get_submodel(shell["id"], i) for i in ids) if sm is not None]

    def templates(self, shell_id: str) -> list[TemplateInfo]:
        return [detect(sm) for sm in self._submodels(shell_id)]

    def statistics(self, external: Optional[dict[str, list[TemplateInfo]]] = None) -> dict[str, Any]:
        """How often the submodels occur in the shells of the repository and in uploaded or linked shells
        (``external``, by hash of the shell id; shells also in the repository count once): supported templates per
        family, the others per semantic ID with the names they are given."""
        repo_ids = [d["id"] for d in self._repo.shell_descriptors()]
        repo_keys = {shell_key(i) for i in repo_ids}
        sources: list[tuple[list[TemplateInfo], bool]] = [(self.templates(i), False) for i in repo_ids]
        sources += [(t, True) for key, t in (external or {}).items() if key not in repo_keys]
        families = {f["key"]: f for f in catalog()["families"]}
        supported: dict[str, dict[str, Any]] = {}
        unsupported: dict[str, dict[str, Any]] = {}
        for templates, is_external in sources:
            seen: set[str] = set()
            for info in templates:
                if info.family and info.parsing == "full":
                    key = info.family
                    entry = supported.setdefault(
                        key, {"family": key, "name": families.get(key, {}).get("name", info.name),
                              "idta": families.get(key, {}).get("idta", info.idta), "shells": 0,
                              "externalShells": 0, "submodels": 0,
                              "emptyTemplates": 0, "versions": {}}
                    )
                    if info.isTemplate:
                        entry["emptyTemplates"] += 1
                    if info.version:
                        entry["versions"][info.version] = entry["versions"].get(info.version, 0) + 1
                else:
                    key = info.semanticId or f"idShort:{info.idShort}"
                    entry = unsupported.setdefault(
                        key, {"semanticId": info.semanticId, "names": {}, "template": info.name, "shells": 0,
                              "externalShells": 0, "submodels": 0}
                    )
                    if info.idShort:
                        entry["names"][info.idShort] = entry["names"].get(info.idShort, 0) + 1
                entry["submodels"] += 1
                if key not in seen:
                    seen.add(key)
                    entry["shells"] += 1
                    entry["externalShells"] += is_external

        def ranked(entries: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
            return sorted(entries.values(), key=lambda e: (-e["shells"], -e["submodels"]))

        for entry in unsupported.values():
            entry["names"] = [name for name, _ in sorted(entry["names"].items(), key=lambda item: -item[1])]
        external_count = sum(1 for _, is_external in sources if is_external)
        return {
            "shells": len(sources),
            "externalShells": external_count,
            "supported": ranked(supported),
            "unsupported": ranked(unsupported),
        }

    def _semantics(self) -> Semantics:
        return Semantics(getattr(self._repo, "get_concept_description", None))

    def technical_data(self, shell_id: str) -> list[TechnicalData]:
        semantics = self._semantics()
        found = (parse_technical_data(sm, detect(sm), semantics) for sm in self._filled(shell_id))
        return [t for t in found if t is not None]

    def indicators(self, shell_id: str) -> Indicators:
        return derive_indicators(self.technical_data(shell_id))

    def estimates(self, shell_id: str, params: EstimateParameters) -> Estimates:
        technical_data = self.technical_data(shell_id)
        return estimate(self.carbon_footprint(shell_id), derive_indicators(technical_data), technical_data, params)

    def documentation(self, shell_id: str) -> list[HandoverDocumentation]:
        found = (parse_handover_documentation(sm) for sm in self._filled(shell_id))
        return [d for d in found if d is not None]

    def maintenance(self, shell_id: str) -> list[MaintenanceInstructions]:
        found = (parse_maintenance_instructions(sm) for sm in self._filled(shell_id))
        return [m for m in found if m is not None]

    def details(self, shell_id: str) -> ProductDetails:
        return ProductDetails(
            templates=self.templates(shell_id),
            nameplate=self.nameplate(shell_id),
            technicalData=self.technical_data(shell_id),
            documentation=self.documentation(shell_id),
            maintenance=self.maintenance(shell_id),
        )

    def _filled(self, shell_id: str) -> list[AasObject]:
        """Submodels ohne leere Template-Kopien."""
        return [sm for sm in self._submodels(shell_id) if not detect(sm).isTemplate]

    def carbon_footprint(self, shell_id: str) -> CarbonFootprintResult:
        result = CarbonFootprintResult()
        for sm in self._submodels(shell_id):
            info = detect(sm)
            if info.family != "carbon-footprint" or info.isTemplate:
                continue
            result.templates.append(info)
            result.footprints.extend(parse_carbon_footprint(sm, info))
        result.summary = summarize(result.footprints)
        return result

    def nameplate(self, shell_id: str) -> Optional[Nameplate]:
        plates = [p for p in (parse_nameplate(sm) for sm in self._submodels(shell_id)) if p is not None]
        # IDTA-Typenschild vor HSU-Variante, das mit Herstellernamen zuerst
        plates.sort(key=lambda p: (p.manufacturerName is None, p.templateVersion == "nicht IDTA"))
        return plates[0] if plates else None

    def hierarchy(self, shell_id: str) -> Optional[Hierarchy]:
        shell = self._repo.get_shell(shell_id)
        if shell is None:
            return None
        found = [h for h in (parse_hierarchy(sm) for sm in self._submodels(shell_id)) if h is not None]
        own = shell["assetInformation"]["globalAssetId"]
        found.sort(key=lambda h: (h.entry_asset_id != own, not h.relations))
        return found[0] if found else None

    # ----------------------------------------------------------------------------------------------------------

    def product_tree(self, shell_id: str) -> Optional[ProductTree]:
        shell = self._repo.get_shell(shell_id)
        if shell is None:
            return None
        hierarchy = self.hierarchy(shell_id)
        root_id = shell["assetInformation"]["globalAssetId"] or shell["id"]
        tree = ProductTree(root=ProductNode(globalAssetId=root_id))
        connections: Connections = {}
        loaded: set[str] = set()
        if hierarchy is not None:
            tree.archeType = hierarchy.arche_type
            tree.hierarchyVersion = hierarchy.version
            tree.warnings.extend(hierarchy.warnings)
            if hierarchy.entry_asset_id and hierarchy.entry_asset_id != root_id:
                tree.warnings.append("EntryNode verweist nicht auf das Asset der Shell")
                root_id = hierarchy.entry_asset_id
            self._merge(connections, hierarchy)
        loaded.add(root_id)
        tree.root = self._node(root_id, None, None, connections, loaded, (), tree)
        return tree

    @staticmethod
    def _merge(connections: Connections, hierarchy: Hierarchy) -> None:
        local: Connections = {}
        for rel in hierarchy.relations:
            parent_id = rel.parent.get("globalAssetId")
            if parent_id and rel.child.get("globalAssetId"):
                local.setdefault(parent_id, []).append((rel.child, rel.relation))
        for parent_id, kids in local.items():
            connections.setdefault(parent_id, kids)  # bereits bekannte Verbindungen haben Vorrang

    def _node(
        self,
        asset_id: str,
        entity: Optional[AasObject],
        relation: Optional[AasObject],
        connections: Connections,
        loaded: set[str],
        path: tuple[str, ...],
        tree: ProductTree,
    ) -> ProductNode:
        tree.nodeCount += 1
        node = ProductNode(globalAssetId=asset_id)
        if entity is not None:
            node.entityIdShort = entity.get("idShort")
            node.bulkCount = bulk_count(entity)
        if relation is not None:
            node.relationIdShort = relation.get("idShort")
        shell = self._repo.get_shell(asset_id)
        if shell is None:
            node.warnings.append("Keine Shell zu dieser globalAssetId geladen")
        else:
            node.shellId = shell["id"]
            node.idShort = shell["idShort"]
            node.displayName = _lang(shell["displayName"])
            node.description = _lang(shell["description"])
            node.nameplate = self.nameplate(shell["id"])
            cf = self.carbon_footprint(shell["id"])
            node.carbonFootprint = cf if cf.footprints else None
            if asset_id not in loaded:
                loaded.add(asset_id)
                sub = self.hierarchy(shell["id"])
                if sub is not None:
                    self._merge(connections, sub)
        if asset_id in path:
            node.warnings.append("Zyklus in der Stückliste, Unterbaum nicht weiter verfolgt")
            return node
        if len(path) >= MAX_DEPTH:
            node.warnings.append("Maximale Tiefe erreicht")
            return node
        for child, rel in connections.get(asset_id, []):
            node.children.append(
                self._node(child["globalAssetId"], child, rel, connections, loaded, (*path, asset_id), tree)
            )
        return node


def _lang(values: list) -> list[LangText]:
    return [LangText(language=v.get("language"), text=v.get("text")) for v in values or []]
