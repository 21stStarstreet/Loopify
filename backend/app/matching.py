"""The hybrid matching engine.

Matching happens in two stages, deliberately kept separate so each can be
reasoned about (and debugged) on its own:

1. Rule-based filtering (taxonomy.py) decides which (material, need) pairs
   are even candidates, and contributes a compatibility score. A material
   outside a need's compatible category set, or further away than the need's
   stated max distance, is never considered — no embedding similarity score
   can override that. This is what keeps the system from producing a
   confident-sounding but practically meaningless match.

2. Within the surviving candidates, three continuous signals are blended
   into a final ranking score:
     - semantic similarity between the material's and need's free-text
       descriptions (captures nuance the category taxonomy can't, e.g. a
       need for "kiln-dried hardwood offcuts" fitting a listing for
       "seasoned oak offcuts, approx 30cm lengths" far better than one for
       "wet pine sawdust", even though both are MaterialCategory.WOOD)
     - proximity (closer is better, and only within the need's own stated
       radius)
     - quantity fit (offered and needed quantities should be of a similar
       order of magnitude; a 50kg offer against a 20-ton need is a poor fit
       even if everything else lines up)

The weights below are intentionally documented and named constants rather
than inline numbers, so they can be tuned or explained in one place.
"""

import logging
import os
import threading
from dataclasses import dataclass
from functools import lru_cache

import numpy as np
from sqlalchemy.orm import Session

from app.impact import estimate_impact, haversine_distance_km, to_tons
from app.models import Business, Match, Material, MaterialNeed, ListingStatus
from app.taxonomy import rule_compatibility_score

logger = logging.getLogger(__name__)

# How much each signal contributes to the final ranking score. Semantic
# similarity carries the most weight because it is the signal that captures
# information the category taxonomy structurally cannot (condition,
# specificity, suitability nuances expressed only in free text). Rule
# compatibility and proximity are the two hard-ish constraints that already
# did most of the filtering work by this point, so they're weighted lower
# here — they decide *whether* a pair is a candidate at all more than they
# decide ranking among candidates. Weights sum to 1.0.
WEIGHT_SEMANTIC = 0.35
WEIGHT_RULE = 0.25
WEIGHT_PROXIMITY = 0.25
WEIGHT_QUANTITY_FIT = 0.15

EMBEDDING_MODEL_NAME = "all-MiniLM-L6-v2"

# huggingface_hub retries a flaky-looking connection several times with
# growing backoff before giving up (by default this can take 30+ seconds).
# That's fine when it eventually succeeds, but turns the *first* match of a
# cold process into a long hang when there's no network route to the hub at
# all (e.g. a sandboxed/offline environment) — worse than just not having the
# embedder. Keep each individual request short; the hard overall timeout
# below is what actually bounds the worst case.
os.environ.setdefault("HF_HUB_DOWNLOAD_TIMEOUT", "3")

# Overall wall-clock budget for loading the embedding model, regardless of
# how many times the underlying HTTP client retries internally. Generous
# enough for a normal first-run download on a decent connection to finish,
# short enough that a genuinely unreachable host degrades to TF-IDF quickly
# instead of blocking the first real request for half a minute.
EMBEDDER_LOAD_TIMEOUT_SECONDS = 8

# Lazily-loaded singleton for the embedding model. Deliberately *not* using
# functools.lru_cache here: lru_cache does not cache a raised exception, so a
# failed load (e.g. no network access to download model weights) would retry
# — and fail slowly — on every single call. These two module-level flags
# memoize success *and* failure, so a missing model degrades once, not once
# per match.
_embedder = None
_embedder_load_attempted = False


def _load_sentence_transformer():
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(EMBEDDING_MODEL_NAME)


def _get_embedder():
    """Return the sentence embedding model, or None if it can't be loaded.

    all-MiniLM-L6-v2 is a small (~80MB), CPU-friendly model — it runs
    comfortably without a GPU, which matters since this is expected to run on
    ordinary developer hardware, not a provisioned ML server. If it can't be
    loaded in time (most commonly: no/slow network access on first run,
    before weights are cached locally), callers fall back to
    `_tfidf_similarity` instead of failing outright or hanging the request —
    see `semantic_similarity` below.
    """
    global _embedder, _embedder_load_attempted
    if not _embedder_load_attempted:
        _embedder_load_attempted = True

        # Run the load on a daemon thread so a hard timeout can be enforced
        # regardless of the download library's own retry/backoff behavior,
        # which is not itself interruptible. A plain daemon thread (rather
        # than concurrent.futures.ThreadPoolExecutor, whose worker threads
        # are joined at interpreter shutdown even after shutdown(wait=False))
        # means an abandoned load — still retrying against an unreachable
        # host — never delays process exit either.
        result: dict[str, object] = {}

        def _load() -> None:
            try:
                result["model"] = _load_sentence_transformer()
            except Exception as exc:  # noqa: BLE001 - reported from the main thread below
                result["error"] = exc

        thread = threading.Thread(target=_load, name="embedder-load", daemon=True)
        thread.start()
        thread.join(timeout=EMBEDDER_LOAD_TIMEOUT_SECONDS)

        if thread.is_alive():
            logger.warning(
                "Falling back to TF-IDF similarity: loading '%s' did not finish within %ss",
                EMBEDDING_MODEL_NAME,
                EMBEDDER_LOAD_TIMEOUT_SECONDS,
            )
            _embedder = None
        elif "error" in result:
            logger.warning(
                "Falling back to TF-IDF similarity: could not load '%s' (%s)",
                EMBEDDING_MODEL_NAME,
                result["error"],
            )
            _embedder = None
        else:
            _embedder = result["model"]
    return _embedder


def _text_for_embedding(category: str, subcategory: str | None, description: str) -> str:
    parts = [category.replace("_", " ")]
    if subcategory:
        parts.append(subcategory)
    parts.append(description)
    return ". ".join(parts)


def _tfidf_similarity(text_a: str, text_b: str) -> float:
    """Fallback semantic similarity using TF-IDF + cosine similarity.

    Used only when the sentence embedding model can't be loaded. It is a
    weaker signal than a real embedding (it matches shared vocabulary rather
    than meaning, so "oak offcuts" vs "hardwood offcuts" scores lower than a
    true embedding would give it), but it has zero external dependencies at
    call time and keeps the rest of the matching pipeline fully functional —
    a scoring step failing here must never take down every match calculation
    with it.
    """
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity

    try:
        matrix = TfidfVectorizer().fit_transform([text_a, text_b])
    except ValueError:
        return 0.0  # e.g. both texts were empty or stopword-only
    return max(0.0, float(cosine_similarity(matrix[0], matrix[1])[0][0]))


def semantic_similarity(text_a: str, text_b: str) -> float:
    """Cosine similarity between two texts' embeddings, clipped to [0, 1].

    Cosine similarity is naturally in [-1, 1]; for short descriptive text
    about physical materials, negative similarity essentially never reflects
    a meaningful signal, so it's clipped at 0 rather than rescaled, to avoid
    inflating unrelated pairs.

    Falls back to `_tfidf_similarity` if the embedding model isn't available.
    """
    model = _get_embedder()
    if model is None:
        return _tfidf_similarity(text_a, text_b)

    embeddings = model.encode([text_a, text_b], normalize_embeddings=True)
    cosine = float(np.dot(embeddings[0], embeddings[1]))
    return max(0.0, cosine)


def quantity_fit_score(offered_value: float, offered_unit: str, needed_value: float, needed_unit: str) -> float:
    """How well two quantities match in order of magnitude, as a 0-1 score.

    Uses the ratio of the smaller to the larger (in tons), so an offer that
    exactly meets the need scores 1.0, and the score degrades symmetrically
    whether the offer is too small or absurdly larger than what's needed.
    """
    offered_tons = to_tons(offered_value, offered_unit)
    needed_tons = to_tons(needed_value, needed_unit)
    if offered_tons <= 0 or needed_tons <= 0:
        return 0.0
    return min(offered_tons, needed_tons) / max(offered_tons, needed_tons)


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


def score_pair(material: Material, need: MaterialNeed, supplier: Business, consumer: Business) -> ScoredCandidate | None:
    """Score one (material, need) pair. Returns None if it fails a hard filter."""
    rule_score = rule_compatibility_score(material.category, need.category)
    if rule_score <= 0.0:
        return None  # not a compatible category pairing at all

    distance_km = haversine_distance_km(
        supplier.latitude, supplier.longitude, consumer.latitude, consumer.longitude
    )
    if distance_km > need.max_distance_km:
        return None  # outside the consumer's acceptable radius

    proximity = 1.0 - (distance_km / need.max_distance_km)
    proximity = max(0.0, min(1.0, proximity))

    semantic = semantic_similarity(
        _text_for_embedding(material.category.value, material.subcategory, material.description),
        _text_for_embedding(need.category.value, need.subcategory, need.description),
    )

    quantity_fit = quantity_fit_score(
        material.quantity_value, material.quantity_unit, need.quantity_value, need.quantity_unit
    )

    final_score = (
        WEIGHT_SEMANTIC * semantic
        + WEIGHT_RULE * rule_score
        + WEIGHT_PROXIMITY * proximity
        + WEIGHT_QUANTITY_FIT * quantity_fit
    )

    exchanged_tons = min(
        to_tons(material.quantity_value, material.quantity_unit),
        to_tons(need.quantity_value, need.quantity_unit),
    )
    impact = estimate_impact(material.category, exchanged_tons, "ton", distance_km)

    return ScoredCandidate(
        material=material,
        need=need,
        rule_score=round(rule_score, 4),
        semantic_score=round(semantic, 4),
        proximity_score=round(proximity, 4),
        quantity_fit_score=round(quantity_fit, 4),
        final_score=round(final_score, 4),
        distance_km=round(distance_km, 2),
        impact=impact,
    )


def find_matches_for_need(db: Session, need: MaterialNeed, limit: int = 10) -> list[ScoredCandidate]:
    """Score every listed, compatible-category material against one need."""
    candidate_categories = [
        m_cat for m_cat, compat in _compatibility_map().items() if need.category in compat
    ]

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
    scored: list[ScoredCandidate] = []
    for material in materials:
        supplier = db.get(Business, material.business_id)
        result = score_pair(material, need, supplier, consumer)
        if result is not None:
            scored.append(result)

    scored.sort(key=lambda c: c.final_score, reverse=True)
    return scored[:limit]


def find_matches_for_material(db: Session, material: Material, limit: int = 10) -> list[ScoredCandidate]:
    """The supply-side mirror of `find_matches_for_need`: score every open,
    compatible need against one newly listed material, so a business that
    lists surplus immediately sees who could use it instead of waiting for a
    buyer to come looking."""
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
    scored: list[ScoredCandidate] = []
    for need in needs:
        consumer = db.get(Business, need.business_id)
        result = score_pair(material, need, supplier, consumer)
        if result is not None:
            scored.append(result)

    scored.sort(key=lambda c: c.final_score, reverse=True)
    return scored[:limit]


@lru_cache(maxsize=1)
def _compatibility_map():
    """Cached accessor for the category compatibility map (material -> {need: weight})."""
    from app.taxonomy import COMPATIBILITY

    return COMPATIBILITY


def persist_match(db: Session, candidate: ScoredCandidate) -> Match:
    """Insert a match, or refresh the scores of an existing one for the same
    (material, need) pair. The match's lifecycle status is left untouched on
    refresh, so re-running the matcher never resets an accepted exchange."""
    fields = dict(
        rule_score=candidate.rule_score,
        semantic_score=candidate.semantic_score,
        proximity_score=candidate.proximity_score,
        quantity_fit_score=candidate.quantity_fit_score,
        final_score=candidate.final_score,
        distance_km=candidate.distance_km,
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
