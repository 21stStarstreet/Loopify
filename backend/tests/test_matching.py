from app.matching import evaluate_pair, find_matches_for_material, find_matches_for_need, screen_need
from app.models import Business, Material, MaterialNeed
from app.quality import PURITY_PENALTY, purity_check


def _need(db, subcategory):
    return db.query(MaterialNeed).filter(MaterialNeed.subcategory == subcategory).one()


def _material(db, subcategory):
    return db.query(Material).filter(Material.subcategory == subcategory).one()


def _eval(db, material, need):
    return evaluate_pair(material, need, db.get(Business, material.business_id), db.get(Business, need.business_id))


def test_activated_carbon_maker_gets_apricot_shells_not_bread(db):
    need = _need(db, "aktif karbon hammaddesi")
    proposed = [c.material.subcategory for c in find_matches_for_need(db, need)]
    assert proposed[0] == "kayısı çekirdeği kabuğu"
    assert "bayat ekmek" not in proposed


def test_incompatible_category_is_never_a_candidate(db):
    verdict = _eval(db, _material(db, "düz cam kırığı"), _need(db, "tekstil elyaf yalıtım girdisi"))
    assert not verdict.accepted and verdict.code == "incompatible_category"


def test_distance_limit_is_a_hard_filter(db):
    # Walnut offcuts are a good description fit for the furniture workshop,
    # but Hekimhan is beyond its 50 km limit.
    verdict = _eval(db, _material(db, "ceviz kesim artığı"), _need(db, "sert ağaç kesim artığı"))
    assert not verdict.accepted and verdict.code == "out_of_range"


def test_description_mismatch_within_same_category(db):
    verdict = _eval(db, _material(db, "kırık çam palet"), _need(db, "sert ağaç kesim artığı"))
    assert not verdict.accepted and verdict.code == "description_mismatch"


def test_purity_requirement_ranks_down_contaminated_scrap(db):
    need = _need(db, "çelik hurdası")
    clean = _eval(db, _material(db, "paslanmaz çelik talaşı"), need).candidate
    oily = _eval(db, _material(db, "karışık araç hurdası"), need).candidate
    assert oily.quality_note and clean.quality_note is None
    assert clean.final_score > oily.final_score


def test_purity_check_respects_explicit_negation():
    # "karışık alaşım yok" (no mixed alloy) must not count as "karışık" (mixed).
    assert purity_check("temiz çelik hurdası", "paslanmaz talaş, karışık alaşım yok") == (1.0, None)
    multiplier, reason = purity_check("temiz çelik hurdası", "karışık hurda, yağ kalıntısı olabilir")
    assert multiplier == PURITY_PENALTY and reason


def test_supply_side_matching_finds_the_insulation_maker_for_denim(db):
    proposed = find_matches_for_material(db, _material(db, "denim kesim artığı"))
    assert "Anadolu Yalıtım Sanayi" in {c.need.business.name for c in proposed}


def test_rankings_are_sorted_and_scores_bounded(db):
    for need in db.query(MaterialNeed).all():
        ranked = find_matches_for_need(db, need)
        scores = [c.final_score for c in ranked]
        assert scores == sorted(scores, reverse=True)
        assert all(0 <= s <= 1 for s in scores)


def test_screening_covers_every_other_listed_material(db):
    need = _need(db, "biyogaz hammaddesi")
    evaluations = screen_need(db, need)
    codes = {e.code for e in evaluations}
    assert "match" in codes and "incompatible_category" in codes
    assert all(e.material.business_id != need.business_id for e in evaluations)


def test_mixed_colours_are_not_contamination():
    need = "minder dolgusu için temiz, kuru pamuklu kumaş artığı. renk karışık olabilir."
    assert purity_check(need, "pamuklu kumaş parçaları, renk karışık, temiz ve kuru") == (1.0, None)


def test_signal_the_buyer_accepts_is_not_penalised():
    # The buyer says paint is fine, so a painted listing isn't ranked down.
    assert purity_check("temiz metal hurda, boyalı olabilir", "boyalı sac kesim artığı") == (1.0, None)


def test_not_mixed_in_the_need_still_penalises_mixed_listings():
    multiplier, _ = purity_check("karışık olmayan çelik hurdası", "karışık hurda")
    assert multiplier == PURITY_PENALTY
