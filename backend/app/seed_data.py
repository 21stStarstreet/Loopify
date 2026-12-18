"""Seed the database with a realistic regional demo scenario.

The scenario is set in and around Malatya, Turkey — a deliberate choice
rather than a generic/global marketplace framing. Industrial symbiosis works
best at a regional scale (short transport distances are what make it
economically and environmentally worthwhile in the first place), so grounding
the demo in one real region makes the pitch concrete instead of abstract.

Run directly (`python -m app.seed_data`) to reset and repopulate the database.
"""

from app.database import Base, SessionLocal, engine
from app.matching import find_matches_for_need, persist_match
from app.models import Business, Material, MaterialCategory, MaterialCondition, MaterialNeed


def reset_db() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


def seed() -> None:
    reset_db()
    db = SessionLocal()
    try:
        # Businesses, all in or near Malatya, Turkey.
        sawmill = Business(
            name="Fırat Kereste",
            sector="sawmill",
            city="Malatya",
            region="Battalgazi",
            latitude=38.3975,
            longitude=38.3650,
            contact_email="info@firatkereste.example.com",
        )
        furniture_workshop = Business(
            name="Malatya Marangoz Atölyesi",
            sector="furniture_workshop",
            city="Malatya",
            region="Yeşilyurt",
            latitude=38.3296,
            longitude=38.2612,
            contact_email="atolye@malatyamarangoz.example.com",
        )
        metal_shop = Business(
            name="Malatya Metal İşleme",
            sector="metal_fabrication",
            city="Malatya",
            region="Merkez",
            latitude=38.3552,
            longitude=38.3095,
            contact_email="iletisim@malatyametal.example.com",
        )
        foundry = Business(
            name="Doğu Döküm Fabrikası",
            sector="foundry",
            city="Malatya",
            region="Organize Sanayi Bölgesi",
            latitude=38.4120,
            longitude=38.2890,
            contact_email="uretim@dogudokum.example.com",
        )
        textile_workshop = Business(
            name="Yeşilyurt Tekstil Atölyesi",
            sector="textile_workshop",
            city="Malatya",
            region="Yeşilyurt",
            latitude=38.3180,
            longitude=38.2700,
            contact_email="info@yesilyurttekstil.example.com",
        )
        insulation_maker = Business(
            name="Anadolu Yalıtım Sanayi",
            sector="insulation_manufacturing",
            city="Malatya",
            region="Organize Sanayi Bölgesi",
            latitude=38.4050,
            longitude=38.2950,
            contact_email="satinalma@anadoluyalitim.example.com",
        )

        db.add_all([sawmill, furniture_workshop, metal_shop, foundry, textile_workshop, insulation_maker])
        db.commit()

        # Supply side: materials offered.
        wood_offcuts = Material(
            business_id=sawmill.id,
            category=MaterialCategory.WOOD,
            subcategory="meşe ve kayın kesim artığı",
            description=(
                "Kurutulmuş meşe ve kayın kesim artıkları, 20-40cm uzunluğunda, "
                "nem oranı düşük, mobilya üretimine uygun temiz parçalar."
            ),
            quantity_value=2.5,
            quantity_unit="ton",
            condition=MaterialCondition.OFFCUT,
        )
        metal_shavings = Material(
            business_id=metal_shop.id,
            category=MaterialCategory.METAL,
            subcategory="paslanmaz çelik talaşı",
            description=(
                "CNC işleme sürecinden çıkan temiz paslanmaz çelik talaşı, "
                "karışık alaşım yok, tek tip 304 kalite."
            ),
            quantity_value=1.2,
            quantity_unit="ton",
            condition=MaterialCondition.SCRAP,
        )
        fabric_scraps = Material(
            business_id=textile_workshop.id,
            category=MaterialCategory.TEXTILE,
            subcategory="pamuklu kumaş artığı",
            description=(
                "Dikim sürecinden artan pamuklu kumaş parçaları, çoğunlukla 30x30cm "
                "üzeri, renk karışık, temiz ve kuru."
            ),
            quantity_value=0.8,
            quantity_unit="ton",
            condition=MaterialCondition.OFFCUT,
        )

        db.add_all([wood_offcuts, metal_shavings, fabric_scraps])
        db.commit()

        # Demand side: inputs businesses are looking for.
        wood_need = MaterialNeed(
            business_id=furniture_workshop.id,
            category=MaterialCategory.WOOD,
            subcategory="sert ağaç kesim artığı",
            description=(
                "Mobilya üretiminde kullanmak üzere kurutulmuş sert ağaç kesim artığı "
                "arıyoruz, tercihen meşe veya kayın, düşük nem oranlı."
            ),
            quantity_value=2.0,
            quantity_unit="ton",
            max_distance_km=50,
        )
        metal_need = MaterialNeed(
            business_id=foundry.id,
            category=MaterialCategory.METAL,
            subcategory="paslanmaz çelik hurdası",
            description=(
                "Döküm sürecinde girdi olarak kullanılmak üzere temiz, karışık olmayan "
                "paslanmaz çelik hurda/talaş arıyoruz."
            ),
            quantity_value=1.0,
            quantity_unit="ton",
            max_distance_km=100,
        )
        textile_need = MaterialNeed(
            business_id=insulation_maker.id,
            category=MaterialCategory.TEXTILE,
            subcategory="tekstil elyaf yalıtım girdisi",
            description=(
                "Yalıtım malzemesi üretiminde hammadde olarak kullanılmak üzere "
                "pamuklu/doğal elyaf ağırlıklı tekstil artığı arıyoruz."
            ),
            quantity_value=0.6,
            quantity_unit="ton",
            max_distance_km=50,
        )

        db.add_all([wood_need, metal_need, textile_need])
        db.commit()

        print("Seeded demo data. Running matching engine for each need:\n")
        for need in [wood_need, metal_need, textile_need]:
            print(f"--- Need #{need.id}: {need.category.value} for {need.business.name} ---")
            candidates = find_matches_for_need(db, need)
            if not candidates:
                print("  No candidates found.")
                continue
            for c in candidates:
                match = persist_match(db, c)
                print(
                    f"  Match: {c.material.business.name} -> {need.business.name} "
                    f"(material #{c.material.id})\n"
                    f"    final_score={c.final_score}  "
                    f"(rule={c.rule_score}, semantic={c.semantic_score}, "
                    f"proximity={c.proximity_score}, qty_fit={c.quantity_fit_score})\n"
                    f"    distance={c.distance_km} km, "
                    f"transport_cost=${match.estimated_transport_cost_usd}, "
                    f"disposal_cost_avoided=${match.estimated_disposal_cost_avoided_usd}, "
                    f"co2e_saved={match.estimated_co2e_saved_kg} kg"
                )
            print()
    finally:
        db.close()


if __name__ == "__main__":
    seed()
