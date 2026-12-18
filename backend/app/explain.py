"""Plain-language explanations of why a match was proposed.

The score breakdown bars show *how much* each signal contributed; these
sentences say *what that means* for the two businesses, using the stored
scores and listing data only (no re-scoring), so an explanation always agrees
with the numbers next to it.
"""

from __future__ import annotations

from app.impact import to_tons
from app.models import Match
from app.taxonomy import compliance_note


def _label(category) -> str:
    return category.value.replace("_", " ")


def explain_match(match: Match) -> list[str]:
    material, need = match.material, match.need
    reasons: list[str] = []

    if match.rule_score >= 1.0:
        reasons.append(f"Direct reuse: {_label(material.category)} offered for a {_label(need.category)} need.")
    else:
        reasons.append(
            f"Cross-category reuse path: {_label(material.category)} as a {_label(need.category)} input "
            f"(compatibility {match.rule_score:.0%})."
        )

    fit = match.semantic_score
    if fit >= 0.7:
        reasons.append("The listing closely matches what the buyer described.")
    elif fit >= 0.4:
        reasons.append("The listing largely matches what the buyer described.")
    else:
        reasons.append("The listing only partly matches what the buyer described; worth confirming details.")

    share = match.distance_km / need.max_distance_km if need.max_distance_km else 0
    reasons.append(
        f"{match.distance_km:.1f} km apart, {share:.0%} of the buyer's {need.max_distance_km:.0f} km limit."
    )

    offered = to_tons(material.quantity_value, material.quantity_unit)
    needed = to_tons(need.quantity_value, need.quantity_unit)
    if offered >= needed:
        reasons.append(
            f"Offer of {offered:g} t fully covers the {needed:g} t needed"
            + (f"; {offered - needed:g} t would remain for other buyers." if offered > needed else ".")
        )
    else:
        reasons.append(f"Offer of {offered:g} t covers {offered / needed:.0%} of the {needed:g} t needed.")

    if match.quality_note:
        reasons.append(f"Ranked down: {match.quality_note}.")

    note = compliance_note(material.category)
    if note:
        reasons.append(note)

    reasons.append(
        f"Keeps {match.tons_diverted:g} t out of disposal, saving a net {match.estimated_co2e_saved_kg:,.0f} kg CO2e "
        f"after transport."
    )
    return reasons
