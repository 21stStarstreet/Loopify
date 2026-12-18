"""Pydantic schemas for request/response validation."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models import ListingStatus, MaterialCategory, MaterialCondition, MatchStatus


class BusinessCreate(BaseModel):
    name: str = Field(min_length=1)
    sector: str = Field(min_length=1)
    city: str = Field(min_length=1)
    region: Optional[str] = None
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
    contact_email: Optional[str] = None


class BusinessOut(BusinessCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class MaterialCreate(BaseModel):
    business_id: int
    category: MaterialCategory
    subcategory: Optional[str] = None
    description: str = Field(min_length=1)
    quantity_value: float = Field(gt=0)
    quantity_unit: str = Field(min_length=1)
    condition: MaterialCondition


class MaterialOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    business_id: int
    category: MaterialCategory
    subcategory: Optional[str]
    description: str
    quantity_value: float
    quantity_unit: str
    condition: MaterialCondition
    status: ListingStatus
    created_at: datetime


class MaterialNeedCreate(BaseModel):
    business_id: int
    category: MaterialCategory
    subcategory: Optional[str] = None
    description: str = Field(min_length=1)
    quantity_value: float = Field(gt=0)
    quantity_unit: str = Field(min_length=1)
    max_distance_km: float = Field(default=200.0, gt=0)


class MaterialNeedOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    business_id: int
    category: MaterialCategory
    subcategory: Optional[str]
    description: str
    quantity_value: float
    quantity_unit: str
    max_distance_km: float
    status: ListingStatus
    created_at: datetime


class MatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    material_id: int
    need_id: int
    rule_score: float
    semantic_score: float
    proximity_score: float
    quantity_fit_score: float
    final_score: float
    distance_km: float
    tons_diverted: float
    similarity_backend: str = "tfidf"
    quality_note: Optional[str] = None
    estimated_transport_cost_usd: float
    estimated_disposal_cost_avoided_usd: float
    estimated_co2e_saved_kg: float
    status: MatchStatus
    created_at: datetime


class MatchStatusUpdate(BaseModel):
    status: MatchStatus


class MatchDetail(MatchOut):
    """A match enriched with the material/need/business context, for display."""

    material: MaterialOut
    need: MaterialNeedOut
    supplier: BusinessOut
    consumer: BusinessOut
    reasons: list[str] = []
    compliance_note: Optional[str] = None


class ScreeningEntry(BaseModel):
    """One listed material's verdict against a need, proposed or ruled out."""

    material: MaterialOut
    supplier: BusinessOut
    accepted: bool
    code: str
    reason: str
    distance_km: Optional[float] = None
    final_score: Optional[float] = None
    semantic_score: Optional[float] = None
    raw_similarity: Optional[float] = None


class ScreeningReport(BaseModel):
    need_id: int
    similarity_backend: str
    screened: int
    proposed: int
    ruled_out: dict[str, int]
    entries: list[ScreeningEntry]
