"""Pydantic schemas for request/response validation."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from app.models import ListingStatus, MaterialCategory, MaterialCondition


class BusinessCreate(BaseModel):
    name: str
    sector: str
    city: str
    region: Optional[str] = None
    latitude: float
    longitude: float
    contact_email: Optional[str] = None


class BusinessOut(BusinessCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime


class MaterialCreate(BaseModel):
    business_id: int
    category: MaterialCategory
    subcategory: Optional[str] = None
    description: str
    quantity_value: float = Field(gt=0)
    quantity_unit: str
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
    description: str
    quantity_value: float = Field(gt=0)
    quantity_unit: str
    max_distance_km: float = 200.0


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
    estimated_transport_cost_usd: float
    estimated_disposal_cost_avoided_usd: float
    estimated_co2e_saved_kg: float
    created_at: datetime


class MatchDetail(MatchOut):
    """A match enriched with the material/need/business context, for display."""

    material: MaterialOut
    need: MaterialNeedOut
    supplier: BusinessOut
    consumer: BusinessOut
