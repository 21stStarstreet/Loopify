"""Purity requirements: a small, explainable rule layer on top of semantics.

Similarity models are bad at negation and at small but decisive details: a
need for "clean, unmixed steel scrap" and a listing for "mixed vehicle scrap,
may have oil residue" look very similar to an embedding (same words, same
topic). For a foundry, though, contamination is often a deal-breaker.

This module looks for explicit purity requirements in a need and explicit
contamination signals in a listing (Turkish and English keyword stems), and
returns a multiplicative penalty plus the reason, so the UI can say exactly
why a seemingly close match was ranked down.
"""

from __future__ import annotations

from typing import Optional
from app.matching_text import normalize_text

# Stems that signal the buyer requires clean / single-type input.
PURITY_REQUIRED = (
    "temiz", "karışık olmayan", "karışık değil", "tek tip", "saf", "katkısız", "ayrıştırılmış",
    "clean", "unmixed", "uncontaminated", "single-type", "sorted", "pure",
)

# Stems that signal the listing may be contaminated or mixed.
CONTAMINATION_SIGNALS = (
    "yağ kalıntı", "yağlı", "kirli", "karışık", "boyalı", "kimyasal bulaş", "çivili",
    "oily", "oil residue", "contaminat", "mixed", "dirty", "painted",
)

# Phrases in the listing that rule contamination out, or use a signal word
# for something that isn't contamination (mixed colours are not mixed
# material).
CONTAMINATION_NEGATIONS = (
    "karışık alaşım yok", "karışık olmayan", "katkısız", "temiz",
    "renk karışık", "renkler karışık", "karışık renk", "renkli karışık",
    "no mixed", "unmixed", "uncontaminated", "clean", "mixed colour", "mixed color",
)

PURITY_PENALTY = 0.75


def purity_check(need_text: str, material_text: str) -> tuple[float, Optional[str]]:
    """Return (multiplier, reason). Multiplier is 1.0 when nothing applies."""
    need = normalize_text(need_text)
    material = normalize_text(material_text)

    if not any(k in need for k in PURITY_REQUIRED):
        return 1.0, None

    # Remove explicit negations first so "karışık alaşım yok" doesn't count
    # as a "karışık" (mixed) contamination signal.
    for negation in CONTAMINATION_NEGATIONS:
        material = material.replace(negation, " ")

    # A signal the buyer mentions themselves ("renk karışık olabilir", mixed
    # colours are fine) is something they accept, not a reason to rank down.
    # Purity phrases are removed first so "karışık olmayan" (not mixed) in
    # the need doesn't read as accepting "karışık".
    tolerated = need
    for phrase in PURITY_REQUIRED:
        tolerated = tolerated.replace(phrase, " ")

    hits = [k for k in CONTAMINATION_SIGNALS if k in material and k not in tolerated]
    if not hits:
        return 1.0, None
    return PURITY_PENALTY, (
        f"Buyer asks for clean/unmixed input, but the listing mentions: {', '.join(hits)}"
    )
