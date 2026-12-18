"""Material category compatibility rules.

This is the rule-based layer of the matching engine. It encodes, per material
category, which *other* categories of input need it can realistically satisfy.
This is not a guess — it reflects documented industrial symbiosis and
recycling practice (e.g. wood offcuts as biomass fuel or particleboard
feedstock, metal shavings as foundry/smelting input, fabric scraps as
insulation or wiping-rag material).

The compatibility map acts as a hard filter before any semantic scoring runs:
a material is only ever compared against needs in a category it is listed as
compatible with. This keeps the embedding layer from being able to produce a
plausible-sounding but practically meaningless match (e.g. "wood" scored
against a "chemical" need just because the free-text descriptions happen to
share vocabulary).

Each compatible category maps to a weight in [0, 1] representing how strong a
fit that category pairing typically is. A material's own category always maps
to itself with weight 1.0 (the most direct reuse case: wood offcuts used by
another woodworking business).
"""

from typing import Optional
from app.models import MaterialCategory as C

COMPATIBILITY: dict[C, dict[C, float]] = {
    C.WOOD: {
        C.WOOD: 1.0,  # direct reuse: another woodworking business
        C.CONSTRUCTION_DEBRIS: 0.6,  # particleboard/engineered wood feedstock
        C.ORGANIC: 0.5,  # biomass fuel / mulch
    },
    C.METAL: {
        C.METAL: 1.0,  # foundry, smelting, metal fabrication input
        C.CONSTRUCTION_DEBRIS: 0.4,  # structural/reinforcement reuse
    },
    C.TEXTILE: {
        C.TEXTILE: 1.0,  # lower-grade textile production, quilting
        C.CONSTRUCTION_DEBRIS: 0.5,  # insulation material
        C.OTHER: 0.4,  # wiping rags, craft materials
    },
    C.PLASTIC: {
        C.PLASTIC: 1.0,  # recycled feedstock for injection molding/extrusion
        C.CONSTRUCTION_DEBRIS: 0.5,  # plastic lumber, composite panels
    },
    C.GLASS: {
        C.GLASS: 1.0,  # glass manufacturing cullet
        C.CONSTRUCTION_DEBRIS: 0.6,  # abrasives, glasscrete aggregate
    },
    C.PAPER_CARDBOARD: {
        C.PAPER_CARDBOARD: 1.0,  # recycled paper/pulp production
        C.OTHER: 0.4,  # packaging fill, mulch
    },
    C.ORGANIC: {
        C.ORGANIC: 1.0,  # composting, biogas, animal feed (if food-grade)
    },
    C.CHEMICAL: {
        C.CHEMICAL: 1.0,  # specialized reuse only; handled conservatively
    },
    C.ELECTRONIC: {
        C.ELECTRONIC: 1.0,  # e-waste recyclers, component/parts harvesting
    },
    C.CONSTRUCTION_DEBRIS: {
        C.CONSTRUCTION_DEBRIS: 1.0,  # aggregate for new construction, landscaping
    },
    C.OTHER: {
        C.OTHER: 0.6,  # no strong structural prior; semantic score carries more weight
    },
}


def rule_compatibility_score(material_category: C, need_category: C) -> float:
    """Return the compatibility weight for a (material, need) category pair.

    Returns 0.0 if the pairing is not in the compatibility map at all, which
    the matching engine treats as "not a candidate" rather than "a weak
    candidate" — see matching.py.
    """
    return COMPATIBILITY.get(material_category, {}).get(need_category, 0.0)


def compatible_categories(material_category: C) -> set[C]:
    """All need-categories a given material category can be matched against."""
    return set(COMPATIBILITY.get(material_category, {}).keys())


# Categories whose movement is regulated as hazardous (or specially
# controlled) waste. Loopify still matches them, because licensed
# recovery is exactly the right outcome for these streams, but flags every
# such match so neither side treats it as an ordinary hand-over.
REGULATED_CATEGORIES: dict[C, str] = {
    C.CHEMICAL: (
        "Regulated stream: used solvents and similar chemical waste must be moved by a licensed "
        "carrier to a licensed recovery facility (in Turkey, under the Waste Management Regulation). "
        "Confirm both parties' licenses before accepting."
    ),
    C.ELECTRONIC: (
        "Regulated stream: waste electrical and electronic equipment must go to an authorized "
        "e-waste treatment facility (in Turkey, under the WEEE regulation). "
        "Confirm the receiver's authorization before accepting."
    ),
}


def compliance_note(category: C) -> Optional[str]:
    return REGULATED_CATEGORIES.get(category)
