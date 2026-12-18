from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.matching import find_matches_for_need, persist_match

router = APIRouter(prefix="/needs", tags=["needs"])


@router.post("/", response_model=schemas.MaterialNeedOut, status_code=201)
def create_need(payload: schemas.MaterialNeedCreate, db: Session = Depends(get_db)):
    business = db.get(models.Business, payload.business_id)
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")

    need = models.MaterialNeed(**payload.model_dump())
    db.add(need)
    db.commit()
    db.refresh(need)
    return need


@router.get("/", response_model=list[schemas.MaterialNeedOut])
def list_needs(
    business_id: int | None = None,
    status: models.ListingStatus | None = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.MaterialNeed)
    if business_id is not None:
        query = query.filter(models.MaterialNeed.business_id == business_id)
    if status is not None:
        query = query.filter(models.MaterialNeed.status == status)
    return query.order_by(models.MaterialNeed.id).all()


@router.get("/{need_id}", response_model=schemas.MaterialNeedOut)
def get_need(need_id: int, db: Session = Depends(get_db)):
    need = db.get(models.MaterialNeed, need_id)
    if need is None:
        raise HTTPException(status_code=404, detail="Need not found")
    return need


@router.post("/{need_id}/find-matches", response_model=list[schemas.MatchOut])
def find_matches(need_id: int, persist: bool = True, limit: int = 10, db: Session = Depends(get_db)):
    """Run the matching engine for a need and return ranked candidates.

    By default the candidates are also persisted as Match rows (persist=True)
    so they show up in match history/reporting; pass persist=false for a
    read-only preview.
    """
    need = db.get(models.MaterialNeed, need_id)
    if need is None:
        raise HTTPException(status_code=404, detail="Need not found")

    candidates = find_matches_for_need(db, need, limit=limit)
    if not persist:
        return [
            schemas.MatchOut(
                id=0,
                material_id=c.material.id,
                need_id=need.id,
                rule_score=c.rule_score,
                semantic_score=c.semantic_score,
                proximity_score=c.proximity_score,
                quantity_fit_score=c.quantity_fit_score,
                final_score=c.final_score,
                distance_km=c.distance_km,
                similarity_backend=c.similarity_backend,
                quality_note=c.quality_note,
                status=models.MatchStatus.PROPOSED,
                created_at=need.created_at,
                **c.impact,
            )
            for c in candidates
        ]

    return [persist_match(db, c) for c in candidates]
