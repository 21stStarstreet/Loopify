"""Labeled sanity benchmark for the semantic layer.

A small set of (need, material) description pairs from the demo region,
each labeled by hand as a sensible input ("good") or not ("bad"). For the
active backend it prints the raw similarity, the calibrated description fit,
and whether the description-fit gate accepts the pair, then the accuracy.

This is a calibration and regression check, not a held-out evaluation: the
TF-IDF calibration range was chosen on these pairs. Its main use is to verify
the embedding calibration on a machine where the model can be downloaded:

    python -m app.evaluate            # uses embeddings if available
    LOOPIFY_DISABLE_EMBEDDINGS=1 python -m app.evaluate
"""

from __future__ import annotations

from app.matching import (
    MIN_DESCRIPTION_FIT,
    SEMANTIC_CALIBRATION,
    _text_for_embedding,
    calibrate,
    get_embedder,
    raw_semantic_similarity,
)
from app.seed_data import MATERIALS, NEEDS

# (need key, material key, is a sensible input)
LABELED_PAIRS: list[tuple[str, str, bool]] = [
    ("carbon_precursor", "apricot_shells", True),
    ("carbon_precursor", "stale_bread", False),
    ("carbon_precursor", "beet_pulp", False),
    ("carbon_precursor", "sawdust", False),
    ("foundry_steel", "stainless_chips", True),
    ("foundry_steel", "steel_offcuts_elazig", True),
    ("fill_aggregate", "concrete_rubble", True),
    ("fill_aggregate", "denim_scraps", False),
    ("fill_aggregate", "hdpe_offcuts", False),
    ("animal_feed", "beet_pulp", True),
    ("animal_feed", "sawdust", False),
    ("animal_feed", "broken_pallets", False),
    ("biogas_feedstock", "apricot_pulp", True),
    ("biogas_feedstock", "broken_pallets", False),
    ("wiping_rags", "cotton_scraps", True),
    ("insulation_fiber", "cotton_scraps", True),
    ("insulation_fiber", "wool_trim", True),
    ("furniture_wood", "oak_offcuts", True),
    ("furniture_wood", "broken_pallets", False),
    ("recycled_polymer", "hdpe_offcuts", True),
    ("recycled_polymer", "shrink_film", True),
    ("box_fiber", "cardboard", True),
    ("box_fiber", "paper_trim", True),
]


def _text(entry) -> str:
    _, category, subcategory, description, *_ = entry
    return _text_for_embedding(category.value, subcategory, description)


def run(wait_for_model_seconds: float = 600) -> float:
    get_embedder(wait_seconds=wait_for_model_seconds)
    correct = 0
    backend_used = None
    print(f"{'need':18} {'material':22} {'label':5} {'raw':>6} {'fit':>5}  verdict")
    for need_key, material_key, good in LABELED_PAIRS:
        raw, backend = raw_semantic_similarity(_text(MATERIALS[material_key]), _text(NEEDS[need_key]))
        backend_used = backend
        fit = calibrate(raw, backend)
        accepted = fit >= MIN_DESCRIPTION_FIT
        ok = accepted == good
        correct += ok
        print(
            f"{need_key:18} {material_key:22} {'good' if good else 'bad':5} {raw:6.3f} {fit:5.2f}  "
            f"{'accept' if accepted else 'reject'}{'' if ok else '   <-- WRONG'}"
        )
    accuracy = correct / len(LABELED_PAIRS)
    low, high = SEMANTIC_CALIBRATION[backend_used]
    print(
        f"\nbackend={backend_used}  calibration=({low}, {high})  gate={MIN_DESCRIPTION_FIT}  "
        f"accuracy={correct}/{len(LABELED_PAIRS)} ({accuracy:.0%})"
    )
    return accuracy


if __name__ == "__main__":
    run()
