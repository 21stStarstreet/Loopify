from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db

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
        estimated_transport_cost_usd=match.estimated_transport_cost_usd,
        estimated_disposal_cost_avoided_usd=match.estimated_disposal_cost_avoided_usd,
        estimated_co2e_saved_kg=match.estimated_co2e_saved_kg,
        created_at=match.created_at,
        material=match.material,
        need=match.need,
        supplier=match.material.business,
        consumer=match.need.business,
    )


@router.get("/", response_model=list[schemas.MatchDetail])
def list_matches(db: Session = Depends(get_db)):
    matches = db.query(models.Match).order_by(models.Match.final_score.desc()).all()
    return [_to_detail(m) for m in matches]


@router.get("/{match_id}", response_model=schemas.MatchDetail)
def get_match(match_id: int, db: Session = Depends(get_db)):
    match = db.get(models.Match, match_id)
    if match is None:
        raise HTTPException(status_code=404, detail="Match not found")
    return _to_detail(match)


@router.get("/summary/impact")
def impact_summary(db: Session = Depends(get_db)):
    """Aggregate impact across all recorded matches — the headline numbers
    for a dashboard or pitch: total CO2e saved, total disposal cost avoided,
    and how many matches contributed to them."""
    matches = db.query(models.Match).all()
    return {
        "total_matches": len(matches),
        "total_co2e_saved_kg": round(sum(m.estimated_co2e_saved_kg for m in matches), 2),
        "total_disposal_cost_avoided_usd": round(
            sum(m.estimated_disposal_cost_avoided_usd for m in matches), 2
        ),
        "total_transport_cost_usd": round(sum(m.estimated_transport_cost_usd for m in matches), 2),
    }
