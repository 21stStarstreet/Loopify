"""The hybrid matching engine.

Matching a (material, need) pair happens in stages, kept separate so each can
be reasoned about, explained to a user, and debugged on its own:

1. Hard filters. A pair is only a candidate if
   - the categories are compatible at all (taxonomy.py), and
   - the supplier is within the need's own stated max distance.
   No similarity score can override these.

2. Description fit. Category alone is too coarse: an activated-carbon maker
   and a biogas plant both post ORGANIC needs, but one wants hard apricot
   shells and the other wants wet fruit pulp. The free-text descriptions are
   compared (see "Semantic signals" below) and calibrated to a 0-1
   "description fit". A pair without enough descriptive evidence is
   rejected as a mismatch, even when the category matches.

3. Ranking. Survivors are ranked by

       final = rule_compatibility * (0.50 * description_fit
                                     + 0.25 * proximity
                                     + 0.25 * quantity_fit)

   The category compatibility weight multiplies the whole score, so a
   cross-category reuse path (e.g. textile scraps as an insulation input,
   weight 0.5) has to be a much better fit on everything else to outrank a
   direct same-category match. Pairs that still end up below a minimum final
   score are rejected as too weak to be worth proposing.

Every rejection carries a machine-readable code and a human-readable reason,
so the UI can show not only what matched but what was ruled out and why.

Semantic signals. Listings are written by local businesses in their own
language (Turkish, in the demo region):
- character n-gram TF-IDF, which needs no download and copes far better with
  Turkish suffixes than word-level TF-IDF ("talaşı", "talaş"); this lexical
  signal decides whether a pair has enough descriptive evidence;
- a multilingual sentence-embedding model, when available, which refines the
  ranking and admits near-paraphrases across languages. Why it does not
  gate on its own is documented next to SEMANTIC_CALIBRATION, and both are
  checked by app/evaluate.py.
"""

from __future__ import annotations

from typing import Optional
import logging
import os
import threading
from dataclasses import dataclass, field
from functools import lru_cache

import numpy as np
from sqlalchemy.orm import Session

from app.impact import estimate_impact, haversine_distance_km, to_tons
from app.matching_text import normalize_text
from app.models import Business, ListingStatus, Match, Material, MaterialNeed
from app.quality import purity_check
from app.taxonomy import rule_compatibility_score

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Scoring constants
# ---------------------------------------------------------------------------

# Weights of the continuous signals inside the ranking score (sum to 1.0).
# Description fit carries half the weight: it is the only signal that knows
# what the material actually *is* beyond its category. Proximity and
# quantity fit split the rest; both matter for whether an exchange is worth
# the trip, neither says anything about whether the material is usable.
WEIGHT_SEMANTIC = 0.50
WEIGHT_PROXIMITY = 0.25
WEIGHT_QUANTITY_FIT = 0.25

# Minimum calibrated description fit for a pair to be proposed at all.
MIN_DESCRIPTION_FIT = 0.18

# Minimum final score for a pair to be proposed.
MIN_FINAL_SCORE = 0.30

# Raw-similarity calibration per signal: (raw value treated as "no
# relationship", raw value treated as "clearly the same thing"), mapped
# linearly onto 0-1 and clipped. Both ranges were measured on the labeled
# pairs in app/evaluate.py and on live screening data from the demo region.
SEMANTIC_CALIBRATION: dict[str, tuple[float, float]] = {
    "tfidf": (0.03, 0.30),
    "embeddings": (0.45, 0.85),
}

# How the two signals combine when the embedding model is available.
#
# Measured finding: on Turkish industrial listings, the multilingual MiniLM
# model scores topical similarity, not suitability. Within one category it
# rates unsuitable inputs about as high as suitable ones (for a furniture
# workshop's hardwood need: sawdust 0.77, broken pallets 0.74), and some
# clearly suitable pairs low (LDPE film for a PE recycler: 0.49). No
# threshold separates those. The character n-gram signal does separate them
# on every labeled pair. So the lexical signal decides whether a pair is
# proposed, and the embedding only refines the ranking, with one exception:
# a near-paraphrase embedding score (e.g. the same material described in two
# different languages, where n-grams cannot overlap) also lets a pair through.
LEXICAL_WEIGHT = 0.7
EMBEDDING_WEIGHT = 0.3
EMBEDDING_PARAPHRASE_RAW = 0.88

# ---------------------------------------------------------------------------
# Embedding model: loaded in the background, never blocks a request
# ---------------------------------------------------------------------------

# Multilingual model: listings are written in Turkish (and potentially any
# language), and an English-only model gives near-random similarities there.
EMBEDDING_MODEL_NAME = "paraphrase-multilingual-MiniLM-L12-v2"

# Keep individual hub requests short so an unreachable hub fails fast.
os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "10")

_embedder = None
_embedder_state = "idle"  # idle -> loading -> ready | failed
_embedder_lock = threading.Lock()
_embedder_done = threading.Event()


def _load_embedder() -> None:
    global _embedder, _embedder_state
    try:
        from sentence_transformers import SentenceTransformer

        model = SentenceTransformer(EMBEDDING_MODEL_NAME)
        _embedder = model
        _embedder_state = "ready"
        logger.info("Semantic matching: using embedding model '%s'", EMBEDDING_MODEL_NAME)
    except Exception as exc:  # noqa: BLE001 - any failure degrades to TF-IDF
        _embedder_state = "failed"
        logger.warning(
            "Semantic matching: embedding model '%s' unavailable (%s); using TF-IDF fallback",
            EMBEDDING_MODEL_NAME,
            exc,
        )
    finally:
        _embedder_done.set()


def _embeddings_disabled() -> bool:
    """Set LOOPIFY_DISABLE_EMBEDDINGS=1 to skip the model entirely (offline
    machines, CI, tests): matching then runs on the TF-IDF backend only."""
    return os.environ.get("LOOPIFY_DISABLE_EMBEDDINGS", "").lower() in ("1", "true", "yes")


def start_embedder_warmup() -> None:
    """Start loading the embedding model on a daemon thread, once.

    The first run downloads several hundred MB of weights; doing that inside
    a request would hang it, and giving up after a short timeout would leave
    the process on the fallback forever. Instead the API serves TF-IDF scores
    until the model is ready, then switches over. A daemon thread never
    delays process exit if the download is still running.
    """
    global _embedder_state
    with _embedder_lock:
        if _embedder_state != "idle":
            return
        if _embeddings_disabled():
            _embedder_state = "failed"
            _embedder_done.set()
            return
        _embedder_state = "loading"
    threading.Thread(target=_load_embedder, name="embedder-load", daemon=True).start()


def get_embedder(wait_seconds: float = 0.0):
    """The embedding model if it is ready (optionally waiting for it), else None."""
    start_embedder_warmup()
    if wait_seconds > 0:
        _embedder_done.wait(timeout=wait_seconds)
    return _embedder if _embedder_state == "ready" else None


def similarity_backend() -> str:
    """Which semantic backend scores are currently computed with."""
    if _embedder_state == "ready":
        return "hybrid"
    if _embedder_state == "loading":
        return "tfidf (embedding model loading)"
    return "tfidf"


# ---------------------------------------------------------------------------
# Semantic similarity
# ---------------------------------------------------------------------------


def _text_for_embedding(category: str, subcategory: Optional[str], description: str) -> str:
    parts = [category.replace("_", " ")]
    if subcategory:
        parts.append(subcategory)
    parts.append(description)
    return normalize_text(". ".join(parts))


def _tfidf_similarity(text_a: str, text_b: str) -> float:
    """Fallback similarity: character n-gram TF-IDF cosine.

    Character 3-5-grams within word boundaries match word stems across
    inflections, which matters for an agglutinative language like Turkish.
    """
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    try:
        matrix = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True).fit_transform(
            [text_a, text_b]
        )
    except ValueError:
        return 0.0
    return max(0.0, float(cosine_similarity(matrix[0], matrix[1])[0][0]))


def _embedding_similarity(text_a: str, text_b: str) -> Optional[float]:
    model = get_embedder()
    if model is None:
        return None
    embeddings = model.encode([text_a, text_b], normalize_embeddings=True)
    return max(0.0, float(np.dot(embeddings[0], embeddings[1])))


def calibrate(raw: float, signal: str) -> float:
    low, high = SEMANTIC_CALIBRATION[signal]
    return max(0.0, min(1.0, (raw - low) / (high - low)))


@dataclass
class DescriptionFit:
    fit: float  # 0-1, used for ranking
    passes: bool  # whether the descriptions are similar enough to propose at all
    lexical: float  # raw character n-gram cosine
    embedding: Optional[float]  # raw embedding cosine, None if the model isn't loaded
    backend: str  # "hybrid" or "tfidf"


def description_fit(material_text: str, need_text: str) -> DescriptionFit:
    lexical = _tfidf_similarity(material_text, need_text)
    lexical_fit = calibrate(lexical, "tfidf")
    embedding = _embedding_similarity(material_text, need_text)
    if embedding is None:
        return DescriptionFit(lexical_fit, lexical_fit >= MIN_DESCRIPTION_FIT, lexical, None, "tfidf")
    fit = LEXICAL_WEIGHT * lexical_fit + EMBEDDING_WEIGHT * calibrate(embedding, "embeddings")
    passes = lexical_fit >= MIN_DESCRIPTION_FIT or embedding >= EMBEDDING_PARAPHRASE_RAW
    return DescriptionFit(fit, passes, lexical, embedding, "hybrid")


def semantic_similarity(text_a: str, text_b: str) -> float:
    """Calibrated 0-1 description fit between two texts."""
    return description_fit(text_a, text_b).fit


def quantity_fit_score(offered_value: float, offered_unit: str, needed_value: float, needed_unit: str) -> float:
    """Ratio of the smaller to the larger quantity (in tons): 1.0 when the
    offer exactly meets the need, degrading symmetrically either way."""
    offered_tons = to_tons(offered_value, offered_unit)
    needed_tons = to_tons(needed_value, needed_unit)
    if offered_tons <= 0 or needed_tons <= 0:
        return 0.0
    return min(offered_tons, needed_tons) / max(offered_tons, needed_tons)


# ---------------------------------------------------------------------------
# Pair evaluation
# ---------------------------------------------------------------------------


@dataclass
class ScoredCandidate:
    material: Material
    need: MaterialNeed
    rule_score: float
    semantic_score: float
    proximity_score: float
    quantity_fit_score: float
    final_score: float
    distance_km: float
    impact: dict[str, float]
    similarity_backend: str = "tfidf"
    quality_note: Optional[str] = None


@dataclass
class PairEvaluation:
    """Full verdict on one (material, need) pair, accepted or not."""

    material: Material
    need: MaterialNeed
    accepted: bool
    code: str  # "match" | "incompatible_category" | "out_of_range" | "description_mismatch" | "weak_fit"
    reason: str
    distance_km: Optional[float] = None
    scores: dict[str, float] = field(default_factory=dict)
    candidate: Optional[ScoredCandidate] = None


def evaluate_pair(material: Material, need: MaterialNeed, supplier: Business, consumer: Business) -> PairEvaluation:
    rule_score = rule_compatibility_score(material.category, need.category)
    if rule_score <= 0.0:
        return PairEvaluation(
            material, need, False, "incompatible_category",
            f"No known reuse path from {material.category.value.replace('_', ' ')} "
            f"to this {need.category.value.replace('_', ' ')} need",
        )

    distance_km = haversine_distance_km(supplier.latitude, supplier.longitude, consumer.latitude, consumer.longitude)
    if distance_km > need.max_distance_km:
        return PairEvaluation(
            material, need, False, "out_of_range",
            f"{distance_km:.0f} km away, beyond the {need.max_distance_km:.0f} km limit",
            distance_km=round(distance_km, 2),
        )

    material_text = _text_for_embedding(material.category.value, material.subcategory, material.description)
    need_text = _text_for_embedding(need.category.value, need.subcategory, need.description)
    described = description_fit(material_text, need_text)
    semantic = described.fit
    backend = described.backend
    proximity = max(0.0, min(1.0, 1.0 - distance_km / need.max_distance_km))
    quantity_fit = quantity_fit_score(
        material.quantity_value, material.quantity_unit, need.quantity_value, need.quantity_unit
    )
    purity_multiplier, quality_note = purity_check(need_text, material_text)
    final_score = purity_multiplier * rule_score * (
        WEIGHT_SEMANTIC * semantic + WEIGHT_PROXIMITY * proximity + WEIGHT_QUANTITY_FIT * quantity_fit
    )
    scores = {
        "raw_similarity": round(described.embedding if described.embedding is not None else described.lexical, 4),
        "lexical_similarity": round(described.lexical, 4),
        "rule_score": round(rule_score, 4),
        "semantic_score": round(semantic, 4),
        "proximity_score": round(proximity, 4),
        "quantity_fit_score": round(quantity_fit, 4),
        "final_score": round(final_score, 4),
    }

    if not described.passes:
        return PairEvaluation(
            material, need, False, "description_mismatch",
            "The category could fit, but the listing doesn't describe the input this buyer is asking for",
            distance_km=round(distance_km, 2), scores=scores,
        )
    if final_score < MIN_FINAL_SCORE:
        return PairEvaluation(
            material, need, False, "weak_fit",
            f"Overall fit {final_score:.2f} is below the {MIN_FINAL_SCORE:.2f} threshold for proposing a match",
            distance_km=round(distance_km, 2), scores=scores,
        )

    exchanged_tons = min(
        to_tons(material.quantity_value, material.quantity_unit),
        to_tons(need.quantity_value, need.quantity_unit),
    )
    candidate = ScoredCandidate(
        material=material,
        need=need,
        distance_km=round(distance_km, 2),
        impact=estimate_impact(material.category, exchanged_tons, "ton", distance_km),
        similarity_backend=backend,
        quality_note=quality_note,
        **{k: v for k, v in scores.items() if k not in ("raw_similarity", "lexical_similarity")},
    )
    return PairEvaluation(
        material, need, True, "match", "Proposed match",
        distance_km=round(distance_km, 2), scores=scores, candidate=candidate,
    )


def score_pair(material: Material, need: MaterialNeed, supplier: Business, consumer: Business) -> Optional[ScoredCandidate]:
    """Score one pair; None if it fails any filter."""
    return evaluate_pair(material, need, supplier, consumer).candidate


# ---------------------------------------------------------------------------
# Search in both directions
# ---------------------------------------------------------------------------


@lru_cache(maxsize=1)
def _compatibility_map():
    """Cached accessor for the category compatibility map (material -> {need: weight})."""
    from app.taxonomy import COMPATIBILITY

    return COMPATIBILITY


def screen_need(db: Session, need: MaterialNeed) -> list[PairEvaluation]:
    """Evaluate every listed material from other businesses against a need,
    including the ones that get ruled out, so the decision is inspectable."""
    materials = (
        db.query(Material)
        .filter(Material.status == ListingStatus.LISTED, Material.business_id != need.business_id)
        .all()
    )
    consumer = db.get(Business, need.business_id)
    return [evaluate_pair(m, need, db.get(Business, m.business_id), consumer) for m in materials]


def find_matches_for_need(db: Session, need: MaterialNeed, limit: int = 10) -> list[ScoredCandidate]:
    """Ranked proposals for one need."""
    candidate_categories = [m_cat for m_cat, compat in _compatibility_map().items() if need.category in compat]
    materials = (
        db.query(Material)
        .filter(
            Material.category.in_(candidate_categories),
            Material.status == ListingStatus.LISTED,
            Material.business_id != need.business_id,
        )
        .all()
    )
    consumer = db.get(Business, need.business_id)
    scored = [
        c for m in materials
        if (c := score_pair(m, need, db.get(Business, m.business_id), consumer)) is not None
    ]
    scored.sort(key=lambda c: c.final_score, reverse=True)
    return scored[:limit]


def find_matches_for_material(db: Session, material: Material, limit: int = 10) -> list[ScoredCandidate]:
    """The supply-side mirror of `find_matches_for_need`: rank every open,
    compatible need for one newly listed material, so a business that lists
    surplus immediately sees who could use it."""
    need_categories = list(_compatibility_map().get(material.category, {}).keys())
    needs = (
        db.query(MaterialNeed)
        .filter(
            MaterialNeed.category.in_(need_categories),
            MaterialNeed.status == ListingStatus.LISTED,
            MaterialNeed.business_id != material.business_id,
        )
        .all()
    )
    supplier = db.get(Business, material.business_id)
    scored = [
        c for n in needs
        if (c := score_pair(material, n, supplier, db.get(Business, n.business_id))) is not None
    ]
    scored.sort(key=lambda c: c.final_score, reverse=True)
    return scored[:limit]


def persist_match(db: Session, candidate: ScoredCandidate) -> Match:
    """Insert a match, or refresh the scores of an existing one for the same
    (material, need) pair. The lifecycle status is left untouched on refresh,
    so re-running the matcher never resets an accepted exchange."""
    fields = dict(
        rule_score=candidate.rule_score,
        semantic_score=candidate.semantic_score,
        proximity_score=candidate.proximity_score,
        quantity_fit_score=candidate.quantity_fit_score,
        final_score=candidate.final_score,
        distance_km=candidate.distance_km,
        similarity_backend=candidate.similarity_backend,
        quality_note=candidate.quality_note,
        **candidate.impact,
    )
    match = (
        db.query(Match)
        .filter(Match.material_id == candidate.material.id, Match.need_id == candidate.need.id)
        .one_or_none()
    )
    if match is None:
        match = Match(material_id=candidate.material.id, need_id=candidate.need.id, **fields)
        db.add(match)
    else:
        for key, value in fields.items():
            setattr(match, key, value)
    db.commit()
    db.refresh(match)
    return match
