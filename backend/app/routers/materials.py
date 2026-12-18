from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app import models, schemas
from app.database import get_db
from app.matching import find_matches_for_material, persist_match

router = APIRouter(prefix="/materials", tags=["materials"])


@router.post("/", response_model=schemas.MaterialOut, status_code=201)
def create_material(payload: schemas.MaterialCreate, db: Session = Depends(get_db)):
    business = db.get(models.Business, payload.business_id)
    if business is None:
        raise HTTPException(status_code=404, detail="Business not found")

    material = models.Material(**payload.model_dump())
    db.add(material)
    db.commit()
    db.refresh(material)
    return material


@router.get("/", response_model=list[schemas.MaterialOut])
def list_materials(
    status: Optional[models.ListingStatus] = None,
    category: Optional[models.MaterialCategory] = None,
    business_id: Optional[int] = None,
    q: Optional[str] = None,
    db: Session = Depends(get_db),
):
    query = db.query(models.Material)
    if status is not None:
        query = query.filter(models.Material.status == status)
    if category is not None:
        query = query.filter(models.Material.category == category)
    if business_id is not None:
        query = query.filter(models.Material.business_id == business_id)
    if q:
        like = f"%{q}%"
        query = query.filter(
            (models.Material.description.ilike(like)) | (models.Material.subcategory.ilike(like))
        )
    return query.order_by(models.Material.id).all()


@router.get("/{material_id}", response_model=schemas.MaterialOut)
def get_material(material_id: int, db: Session = Depends(get_db)):
    material = db.get(models.Material, material_id)
    if material is None:
        raise HTTPException(status_code=404, detail="Material not found")
    return material


@router.post("/{material_id}/find-matches", response_model=list[schemas.MatchOut])
def find_matches(material_id: int, limit: int = 10, db: Session = Depends(get_db)):
    """Run the matching engine from the supply side: rank the open needs this
    material could fill, and persist them as proposed matches."""
    material = db.get(models.Material, material_id)
    if material is None:
        raise HTTPException(status_code=404, detail="Material not found")
    candidates = find_matches_for_material(db, material, limit=limit)
    return [persist_match(db, c) for c in candidates]
