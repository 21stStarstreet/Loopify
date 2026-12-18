from types import SimpleNamespace

from app.allocation import allocate_one_to_one, totals
from app.models import MatchStatus


def m(material, need, score, status=MatchStatus.PROPOSED, tons=1.0):
    return SimpleNamespace(
        material_id=material, need_id=need, final_score=score, status=status, tons_diverted=tons,
        estimated_co2e_saved_kg=100 * tons, estimated_disposal_cost_avoided_usd=10 * tons,
        estimated_transport_cost_usd=1.0,
    )


def test_each_material_and_need_used_once():
    chosen = allocate_one_to_one([m(1, 1, 0.9), m(1, 2, 0.8), m(2, 1, 0.7), m(2, 2, 0.6)])
    assert {(c.material_id, c.need_id) for c in chosen} == {(1, 1), (2, 2)}


def test_declined_matches_never_count():
    assert allocate_one_to_one([m(1, 1, 0.9, MatchStatus.DECLINED)]) == []


def test_committed_matches_take_priority_over_higher_scored_proposals():
    chosen = allocate_one_to_one([m(1, 1, 0.95), m(2, 1, 0.5, MatchStatus.ACCEPTED)])
    assert [(c.material_id, c.need_id) for c in chosen] == [(2, 1)]


def test_totals():
    t = totals([m(1, 1, 0.9, tons=2), m(2, 2, 0.8, tons=3)])
    assert t["matches"] == 2 and t["tons_diverted"] == 5 and t["co2e_saved_kg"] == 500
