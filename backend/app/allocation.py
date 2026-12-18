"""Turn a pile of candidate matches into a set that could all happen at once.

The matching engine is deliberately generous: it proposes every compatible,
in-range material for a need, and the same material may be proposed to
several needs. That is the right behavior for discovery, but the wrong input
for an impact claim, because a material can only be handed over once and a
need only filled once.

`allocate_one_to_one` picks a non-conflicting subset greedily by final score.
Already-committed matches (accepted/completed) are taken first, since those
pairings are decided; declined matches never count. Greedy-by-score is not a
global optimum, but it is simple, explainable, and never overcounts, which is
what matters for a number shown to a judge, a city, or an investor.
"""

from collections.abc import Iterable

from app.models import Match, MatchStatus

_COMMITTED = (MatchStatus.ACCEPTED, MatchStatus.COMPLETED)


def allocate_one_to_one(matches: Iterable[Match]) -> list[Match]:
    live = [m for m in matches if m.status != MatchStatus.DECLINED]
    ordered = sorted(
        live,
        key=lambda m: (m.status in _COMMITTED, m.final_score),
        reverse=True,
    )
    used_materials: set[int] = set()
    used_needs: set[int] = set()
    chosen: list[Match] = []
    for match in ordered:
        if match.material_id in used_materials or match.need_id in used_needs:
            continue
        used_materials.add(match.material_id)
        used_needs.add(match.need_id)
        chosen.append(match)
    return chosen


def totals(matches: Iterable[Match]) -> dict[str, float]:
    matches = list(matches)
    return {
        "matches": len(matches),
        "tons_diverted": round(sum(m.tons_diverted for m in matches), 2),
        "co2e_saved_kg": round(sum(m.estimated_co2e_saved_kg for m in matches), 2),
        "disposal_cost_avoided_usd": round(sum(m.estimated_disposal_cost_avoided_usd for m in matches), 2),
        "transport_cost_usd": round(sum(m.estimated_transport_cost_usd for m in matches), 2),
    }
