from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.allocation import allocate_one_to_one, totals
from app.database import get_db
from app.explain import explain_match
from app.impact import METHODOLOGY
from app.taxonomy import compliance_note

router = APIRouter(prefix="/matches", tags=["matches"])


def _to_detail(match: models.Match) -> schemas.MatchDetail:
    return schemas.MatchDetail(
        id=match.id,
        material_id=match.material_id,
        need_id=match.need_id,
        rule_score=match.rule_score,
        semantic_score=match.semantic_score,
        proximity_score=match.proximity_score,
        quantity_fit_score=match.quantity_fit_score,
        final_score=match.final_score,
        distance_km=match.distance_km,
        tons_diverted=match.tons_diverted,
        similarity_backend=match.similarity_backend,
        quality_note=match.quality_note,
        estimated_transport_cost_usd=match.estimated_transport_cost_usd,
        estimated_disposal_cost_avoided_usd=match.estimated_disposal_cost_avoided_usd,
        estimated_co2e_saved_kg=match.estimated_co2e_saved_kg,
        status=match.status,
        created_at=match.created_at,
        material=match.material,
        need=match.need,
        supplier=match.material.business,
        consumer=match.need.business,
        reasons=explain_match(match),
        compliance_note=compliance_note(match.material.category),
    )


# Transitions allowed from each current status. A match starts PROPOSED and
# can move forward to an outcome, but never backward once decided — e.g. you
# can't "un-complete" an exchange that already happened.
_ALLOWED_TRANSITIONS: dict[models.MatchStatus, set[models.MatchStatus]] = {
    models.MatchStatus.PROPOSED: {models.MatchStatus.ACCEPTED, models.MatchStatus.DECLINED},
    models.MatchStatus.ACCEPTED: {models.MatchStatus.COMPLETED, models.MatchStatus.DECLINED},
    models.MatchStatus.COMPLETED: set(),
    models.MatchStatus.DECLINED: set(),
}


@router.get("/", response_model=list[schemas.MatchDetail])
def list_matches(
    need_id: Optional[int] = None,
    material_id: Optional[int] = None,
    status: Optional[models.MatchStatus] = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Match)
    if need_id is not None:
        query = query.filter(models.Match.need_id == need_id)
    if material_id is not None:
        query = query.filter(models.Match.material_id == material_id)
    if status is not None:
        query = query.filter(models.Match.status == status)
    matches = query.order_by(models.Match.final_score.desc()).all()
    return [_to_detail(m) for m in matches]


@router.get("/{match_id}", response_model=schemas.MatchDetail)
def get_match(match_id: int, db: Session = Depends(get_db)):
    match = db.get(models.Match, match_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return _to_detail(match)


@router.patch("/{match_id}/status", response_model=schemas.MatchDetail)
def update_match_status(match_id: int, payload: schemas.MatchStatusUpdate, db: Session = Depends(get_db)):
    """Move a match through its lifecycle (propose -> accept -> complete, or
    decline at any point before completion).

    Accepting a match takes the underlying material and need off the market
    (status -> MATCHED) so the matching engine stops proposing them to other
    needs/materials. Completing or declining doesn't change the listing
    status further here: a completed exchange is handled as a follow-up
    listing update (e.g. archiving), and a decline simply releases nothing
    extra since the listings were never locked for a merely-proposed match.
    """
    match = db.get(models.Match, match_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")

    current = models.MatchStatus(match.status)
    target = payload.status
    if target == current:
        return _to_detail(match)
    if target not in _ALLOWED_TRANSITIONS.get(current, set()):
        raise HTTPException(
            status_code=409,
            detail=f"Cannot move a match from '{current.value}' to '{target.value}'",
        )

    if target == models.MatchStatus.ACCEPTED:
        # A material can only be given away once and a need filled once:
        # refuse to accept a proposal whose material or need is already
        # promised to (or delivered in) another exchange.
        if match.material.status != models.ListingStatus.LISTED:
            raise HTTPException(status_code=409, detail="This material is already promised to another exchange")
        if match.need.status != models.ListingStatus.LISTED:
            raise HTTPException(status_code=409, detail="This need is already filled by another exchange")

    match.status = target

    if target == models.MatchStatus.ACCEPTED:
        match.material.status = models.ListingStatus.MATCHED
        match.need.status = models.ListingStatus.MATCHED
    elif target == models.MatchStatus.DECLINED and current == models.MatchStatus.ACCEPTED:
        # Releasing an accepted-but-not-completed match: reopen the listings
        # so the matching engine can propose them again.
        match.material.status = models.ListingStatus.LISTED
        match.need.status = models.ListingStatus.LISTED
    elif target == models.MatchStatus.COMPLETED:
        match.material.status = models.ListingStatus.CLAIMED
        match.need.status = models.ListingStatus.CLAIMED

    db.commit()
    db.refresh(match)
    return _to_detail(match)


@router.get("/summary/impact")
def impact_summary(db: Session = Depends(get_db)):
    """Headline impact numbers, computed so they can't be inflated.

    Several candidate matches usually compete for the same need (and the same
    material can be a candidate for several needs), but each need can only be
    filled once and each material only given away once. Summing every
    candidate would count the same tons several times over, so:

    - potential: a one-to-one allocation of materials to needs (see
      app.allocation), i.e. what the platform could realistically divert
      right now if the best non-conflicting matches all went ahead;
    - committed: matches both sides have accepted or completed;
    - realized: matches marked completed, i.e. exchanges that happened.
    """
    matches = db.query(models.Match).all()
    potential = allocate_one_to_one(matches)
    committed = [
        m for m in matches if m.status in (models.MatchStatus.ACCEPTED, models.MatchStatus.COMPLETED)
    ]
    realized = [m for m in matches if m.status == models.MatchStatus.COMPLETED]

    needs = db.query(models.MaterialNeed).all()
    filled = {m.need_id for m in committed}
    committed_distances = sorted(m.distance_km for m in committed)
    median_distance = (
        committed_distances[len(committed_distances) // 2] if committed_distances else None
    )
    return {
        "candidate_matches": len(matches),
        "needs_posted": len(needs),
        "needs_filled": len(filled),
        "median_committed_distance_km": median_distance,
        "potential": totals(potential),
        "committed": totals(committed),
        "realized": totals(realized),
    }


@router.get("/summary/methodology")
def impact_methodology():
    """How every impact number is produced: formula, factors, sources,
    success metrics and limitations."""
    return METHODOLOGY
