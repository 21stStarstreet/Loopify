"""SQLAlchemy ORM models.

Loopify models two sides of a market:

- a Business lists Material it has as surplus/waste (the supply side), and
- the same or another Business lists a MaterialNeed describing what it could
  use as an input (the demand side).

A Match links one Material to one MaterialNeed, carries the full score
breakdown (not just the final number) so the reasoning is inspectable, and
carries the computed logistics/impact numbers so they don't need to be
recomputed every time a match is displayed.
"""

import enum
from datetime import datetime, timezone

from sqlalchemy import (
    Column,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import relationship

from app.database import Base


def _utcnow() -> datetime:
    """Naive UTC timestamp (SQLite has no timezone type); replaces the
    deprecated datetime.utcnow()."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class MaterialCategory(str, enum.Enum):
    WOOD = "wood"
    METAL = "metal"
    TEXTILE = "textile"
    PLASTIC = "plastic"
    GLASS = "glass"
    PAPER_CARDBOARD = "paper_cardboard"
    ORGANIC = "organic"
    CHEMICAL = "chemical"
    ELECTRONIC = "electronic"
    CONSTRUCTION_DEBRIS = "construction_debris"
    OTHER = "other"


class MaterialCondition(str, enum.Enum):
    OFFCUT = "offcut"  # clean, unused leftover from production (e.g. wood offcuts)
    SCRAP = "scrap"  # process byproduct, not a finished piece (e.g. metal shavings)
    SURPLUS_NEW = "surplus_new"  # unused stock, overordered or discontinued
    USED_FUNCTIONAL = "used_functional"  # used but still structurally/functionally sound


class ListingStatus(str, enum.Enum):
    LISTED = "listed"
    MATCHED = "matched"
    CLAIMED = "claimed"
    ARCHIVED = "archived"


class MatchStatus(str, enum.Enum):
    """Lifecycle of a single proposed pairing, independent of the listing
    statuses above: a listing can have several proposed matches at once, but
    only one of them can be accepted/completed."""

    PROPOSED = "proposed"  # suggested by the matching engine, not yet acted on
    ACCEPTED = "accepted"  # the two businesses agreed to the exchange
    COMPLETED = "completed"  # the exchange actually happened
    DECLINED = "declined"  # one side turned it down; listings stay open


class Business(Base):
    __tablename__ = "businesses"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(200), nullable=False)
    sector = Column(String(100), nullable=False)  # free-text industry sector, e.g. "furniture_workshop"
    city = Column(String(100), nullable=False)
    region = Column(String(100), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    contact_email = Column(String(200), nullable=True)
    created_at = Column(DateTime, default=_utcnow)

    materials = relationship("Material", back_populates="business", cascade="all, delete-orphan")
    needs = relationship("MaterialNeed", back_populates="business", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<Business {self.id} {self.name!r}>"


class Material(Base):
    """A surplus/waste material a business is offering (the supply side)."""

    __tablename__ = "materials"

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)

    category = Column(Enum(MaterialCategory), nullable=False)
    subcategory = Column(String(150), nullable=True)  # e.g. "pine offcuts", "stainless steel shavings"
    description = Column(Text, nullable=False)  # free text, used for semantic matching

    quantity_value = Column(Float, nullable=False)
    quantity_unit = Column(String(20), nullable=False)  # "kg", "ton", "m3", "piece", "liter"

    condition = Column(Enum(MaterialCondition), nullable=False)
    status = Column(Enum(ListingStatus), default=ListingStatus.LISTED, nullable=False)

    created_at = Column(DateTime, default=_utcnow)

    business = relationship("Business", back_populates="materials")
    matches = relationship("Match", back_populates="material", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<Material {self.id} {self.category} from business {self.business_id}>"


class MaterialNeed(Base):
    """An input a business is looking for (the demand side)."""

    __tablename__ = "material_needs"

    id = Column(Integer, primary_key=True, index=True)
    business_id = Column(Integer, ForeignKey("businesses.id"), nullable=False)

    category = Column(Enum(MaterialCategory), nullable=False)
    subcategory = Column(String(150), nullable=True)
    description = Column(Text, nullable=False)

    quantity_value = Column(Float, nullable=False)
    quantity_unit = Column(String(20), nullable=False)

    max_distance_km = Column(Float, nullable=False, default=200.0)
    status = Column(Enum(ListingStatus), default=ListingStatus.LISTED, nullable=False)

    created_at = Column(DateTime, default=_utcnow)

    business = relationship("Business", back_populates="needs")
    matches = relationship("Match", back_populates="need", cascade="all, delete-orphan")

    def __repr__(self) -> str:
        return f"<MaterialNeed {self.id} {self.category} for business {self.business_id}>"


class Match(Base):
    """A scored pairing between one Material and one MaterialNeed."""

    __tablename__ = "matches"
    # One row per (material, need) pair: re-running the matcher refreshes the
    # scores of an existing pairing instead of inserting a duplicate, which
    # would otherwise inflate every aggregate impact figure.
    __table_args__ = (UniqueConstraint("material_id", "need_id", name="uq_match_pair"),)

    id = Column(Integer, primary_key=True, index=True)
    material_id = Column(Integer, ForeignKey("materials.id"), nullable=False)
    need_id = Column(Integer, ForeignKey("material_needs.id"), nullable=False)

    # score breakdown, each in [0, 1], kept separately so the UI can show *why*
    # a match was ranked the way it was, not just a single opaque number
    rule_score = Column(Float, nullable=False)
    semantic_score = Column(Float, nullable=False)
    proximity_score = Column(Float, nullable=False)
    quantity_fit_score = Column(Float, nullable=False)
    final_score = Column(Float, nullable=False)

    distance_km = Column(Float, nullable=False)
    tons_diverted = Column(Float, nullable=False, default=0.0)
    # which semantic backend produced semantic_score ("embeddings" or "tfidf")
    similarity_backend = Column(String(20), nullable=False, default="tfidf")
    # set when a purity requirement ranked this match down (see quality.py)
    quality_note = Column(String(300), nullable=True)
    estimated_transport_cost_usd = Column(Float, nullable=False)
    estimated_disposal_cost_avoided_usd = Column(Float, nullable=False)
    estimated_co2e_saved_kg = Column(Float, nullable=False)

    status = Column(Enum(MatchStatus), default=MatchStatus.PROPOSED, nullable=False)

    created_at = Column(DateTime, default=_utcnow)

    material = relationship("Material", back_populates="matches")
    need = relationship("MaterialNeed", back_populates="matches")

    def __repr__(self) -> str:
        return f"<Match material={self.material_id} need={self.need_id} score={self.final_score:.2f}>"
