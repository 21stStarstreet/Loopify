"""Seed the database with a realistic regional demo scenario.

The scenario is set in and around Malatya, Turkey, a deliberate choice rather
than a generic/global marketplace framing. Industrial symbiosis works best at
a regional scale (short transport distances are what make it economically and
environmentally worthwhile in the first place), so grounding the demo in one
real region makes the pitch concrete instead of abstract.

The material streams mirror the region's actual economy: apricot processing
(Malatya is the world's largest dried-apricot producer), sugar beet
processing, furniture and woodworking, textiles and carpet weaving, metal
fabrication and casting in the organized industrial zone, construction, and
food retail/bakeries.

Every business name, address and email below is fictional. Coordinates are
plausible locations for the named districts, not real premises.

The scenario is built so the engine's behavior is visible, not just its
output:
- most needs have several competing candidates, so ranking matters;
- some candidates are compatible but too far away (hard distance filter);
- some materials are near a need but in an incompatible category (never
  considered at all);
- the same material is a candidate for more than one need, which is why the
  impact summary uses a one-to-one allocation rather than a naive sum;
- a few matches are already accepted/completed, so committed and realized
  impact are non-zero.

Run directly (`python -m app.seed_data`) to reset and repopulate the database.
"""

from app.database import Base, SessionLocal, engine
from app.matching import find_matches_for_need, get_embedder, persist_match, similarity_backend
from app.models import (
    Business,
    ListingStatus,
    Match,
    MatchStatus,
    Material,
    MaterialCategory as C,
    MaterialCondition as Cond,
    MaterialNeed,
)


def reset_db() -> None:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)


# key: (name, sector, region, lat, lng)
BUSINESSES: dict[str, tuple[str, str, str, float, float]] = {
    # woodworking
    "sawmill": ("Fırat Kereste", "sawmill", "Battalgazi", 38.3975, 38.3650),
    "furniture": ("Malatya Marangoz Atölyesi", "furniture_workshop", "Yeşilyurt", 38.3296, 38.2612),
    "pallets": ("Beydağı Palet", "pallet_manufacturing", "Organize Sanayi Bölgesi", 38.4080, 38.2710),
    "carpentry_far": ("Hekimhan Doğrama", "joinery", "Hekimhan", 38.8160, 37.9310),
    # metal
    "metal_shop": ("Malatya Metal İşleme", "metal_fabrication", "Merkez", 38.3552, 38.3095),
    "foundry": ("Doğu Döküm Fabrikası", "foundry", "Organize Sanayi Bölgesi", 38.4120, 38.2890),
    "auto_repair": ("Sanayi Oto Tamir", "auto_repair", "Battalgazi", 38.3820, 38.3420),
    "steel_elazig": ("Harput Çelik Konstrüksiyon", "steel_fabrication", "Elazığ", 38.6750, 39.2220),
    # textile
    "textile": ("Yeşilyurt Tekstil Atölyesi", "textile_workshop", "Yeşilyurt", 38.3180, 38.2700),
    "carpet": ("Akçadağ Halı Dokuma", "carpet_weaving", "Akçadağ", 38.3450, 37.9700),
    "denim": ("Kernek Konfeksiyon", "garment_manufacturing", "Merkez", 38.3610, 38.3240),
    "insulation": ("Anadolu Yalıtım Sanayi", "insulation_manufacturing", "Organize Sanayi Bölgesi", 38.4050, 38.2950),
    "rags": ("Temiz Bez Endüstriyel Temizlik", "industrial_cleaning_supplies", "Battalgazi", 38.3900, 38.3550),
    # organic / food
    "apricot": ("Kayısıköy Kuru Meyve İşleme", "apricot_processing", "Yazıhan", 38.5960, 38.1770),
    "apricot_2": ("Battalgazi Kayısı Paketleme", "apricot_packing", "Battalgazi", 38.4100, 38.3750),
    "sugar": ("Tohma Pancar İşleme", "sugar_beet_processing", "Merkez", 38.3700, 38.2900),
    "bakery": ("Saray Fırın Grubu", "industrial_bakery", "Merkez", 38.3500, 38.3150),
    "biogas": ("Malatya Biyogaz Enerji", "biogas_plant", "Battalgazi", 38.4400, 38.4000),
    "livestock": ("Doğanşehir Besi Çiftliği", "livestock_farm", "Doğanşehir", 38.0930, 37.8760),
    "carbon": ("Aktif Karbon Teknoloji", "activated_carbon_production", "Organize Sanayi Bölgesi", 38.4150, 38.2800),
    # plastic / paper
    "packaging": ("Malatya Ambalaj", "plastic_packaging", "Organize Sanayi Bölgesi", 38.4020, 38.2760),
    "plastic_recycler": ("Döngü Plastik Geri Kazanım", "plastic_recycling", "Yazıhan", 38.5800, 38.1900),
    "supermarket_dc": ("Merkez Market Dağıtım Deposu", "retail_distribution", "Yeşilyurt", 38.3100, 38.2500),
    "print_shop": ("İnönü Matbaacılık", "printing", "Merkez", 38.3580, 38.3200),
    "box_maker": ("Kale Karton Kutu", "corrugated_box_manufacturing", "Battalgazi", 38.4000, 38.3800),
    # construction
    "demolition": ("Malatya Yıkım ve Hafriyat", "demolition", "Yeşilyurt", 38.3000, 38.2400),
    "glass_shop": ("Şeffaf Cam Doğrama", "glass_processing", "Merkez", 38.3530, 38.3000),
    "contractor": ("Yeni Malatya Yapı", "construction_contractor", "Battalgazi", 38.4200, 38.3600),
    "debris_far": ("Kale Taş Ocağı", "quarry", "Kale", 38.4000, 38.7500),
    # hazardous streams
    "paint_shop": ("Renk Boya Kaplama", "industrial_coating", "Organize Sanayi Bölgesi", 38.4060, 38.2840),
    "solvent_recovery": ("Fırat Solvent Geri Kazanım", "solvent_recovery", "Organize Sanayi Bölgesi", 38.4180, 38.2650),
    "pc_repair": ("Teknik Bilgisayar Servis", "electronics_repair", "Merkez", 38.3560, 38.3110),
    "ewaste": ("Doğu Anadolu E-Atık", "e_waste_recycling", "Elazığ", 38.6700, 39.2000),
}

# key: (business, category, subcategory, description, qty, unit, condition)
MATERIALS = {
    "oak_offcuts": ("sawmill", C.WOOD, "meşe ve kayın kesim artığı",
        "Kurutulmuş meşe ve kayın kesim artıkları, 20-40cm uzunluğunda, nem oranı düşük, mobilya üretimine uygun temiz parçalar.",
        2.5, "ton", Cond.OFFCUT),
    "broken_pallets": ("pallets", C.WOOD, "kırık çam palet",
        "Hasarlı çam paletlerden sökülmüş tahtalar, çivili, yer yer kırık; yakacak veya yonga levha girdisi olarak uygun.",
        4.0, "ton", Cond.SCRAP),
    "walnut_far": ("carpentry_far", C.WOOD, "ceviz kesim artığı",
        "Kurutulmuş ceviz kesim artıkları, kaliteli sert ağaç, mobilya ve küçük ahşap ürünlere uygun.",
        1.5, "ton", Cond.OFFCUT),
    "sawdust": ("sawmill", C.WOOD, "talaş ve yonga",
        "Kereste biçme sürecinden çıkan kuru talaş ve yonga, katkısız, çuvallı.",
        8.0, "ton", Cond.SCRAP),
    "stainless_chips": ("metal_shop", C.METAL, "paslanmaz çelik talaşı",
        "CNC işleme sürecinden çıkan temiz paslanmaz çelik talaşı, karışık alaşım yok, tek tip 304 kalite.",
        1.2, "ton", Cond.SCRAP),
    "mixed_scrap": ("auto_repair", C.METAL, "karışık araç hurdası",
        "Araç tamirinden çıkan karışık demir-çelik parçalar, fren diskleri ve egzoz parçaları; yağ kalıntısı olabilir.",
        2.0, "ton", Cond.SCRAP),
    "steel_offcuts_elazig": ("steel_elazig", C.METAL, "yapı çeliği kesim artığı",
        "Konstrüksiyon imalatından kalan S235 yapı çeliği profil ve sac kesim artıkları, temiz.",
        3.0, "ton", Cond.OFFCUT),
    "cotton_scraps": ("textile", C.TEXTILE, "pamuklu kumaş artığı",
        "Dikim sürecinden artan pamuklu kumaş parçaları, çoğunlukla 30x30cm üzeri, renk karışık, temiz ve kuru.",
        0.8, "ton", Cond.OFFCUT),
    "wool_trim": ("carpet", C.TEXTILE, "yün halı kırpıntısı",
        "El dokuması halı kırpma işleminden çıkan doğal yün lif ve kırpıntılar, boyalı, kuru.",
        0.5, "ton", Cond.SCRAP),
    "denim_scraps": ("denim", C.TEXTILE, "denim kesim artığı",
        "Kot pantolon kesiminden çıkan pamuk ağırlıklı denim parçaları, metal aksesuarsız.",
        1.1, "ton", Cond.OFFCUT),
    "apricot_pulp": ("apricot", C.ORGANIC, "kayısı posası ve ıskarta meyve",
        "Kurutma öncesi ayıklanan çürük ve ezik kayısılar ile işleme posası, organik, katkısız.",
        25.0, "ton", Cond.SCRAP),
    "apricot_shells": ("apricot_2", C.ORGANIC, "kayısı çekirdeği kabuğu",
        "Kayısı çekirdeği kırma işleminden çıkan sert çekirdek kabukları, kuru, yüksek karbon içerikli.",
        6.0, "ton", Cond.SCRAP),
    "beet_pulp": ("sugar", C.ORGANIC, "şeker pancarı küspesi",
        "Şeker üretiminden çıkan yaş pancar küspesi, hayvan yemi olarak kullanılabilir, taze.",
        15.0, "ton", Cond.SCRAP),
    "stale_bread": ("bakery", C.ORGANIC, "bayat ekmek",
        "Satılmayan bayat ekmek ve unlu mamuller, gıda kalitesinde, günlük toplanır.",
        2.0, "ton", Cond.SURPLUS_NEW),
    "shrink_film": ("apricot_2", C.PLASTIC, "LDPE streç film",
        "Palet sarımından çıkan temiz LDPE streç film, etiketsiz, balyalanmış.",
        1.5, "ton", Cond.SCRAP),
    "hdpe_offcuts": ("packaging", C.PLASTIC, "HDPE üretim fire",
        "Enjeksiyon kalıplamadan çıkan HDPE çapak ve hatalı kasalar, tek renk, temiz.",
        2.5, "ton", Cond.SCRAP),
    "cardboard": ("supermarket_dc", C.PAPER_CARDBOARD, "oluklu karton",
        "Depo boşaltmasından çıkan katlanmış oluklu karton kutular, kuru, balyalı.",
        4.0, "ton", Cond.USED_FUNCTIONAL),
    "paper_trim": ("print_shop", C.PAPER_CARDBOARD, "kağıt kesim firesi",
        "Baskı sonrası giyotin kesiminden çıkan beyaz kağıt şeritleri, mürekkepsiz kenarlar.",
        1.0, "ton", Cond.OFFCUT),
    "concrete_rubble": ("demolition", C.CONSTRUCTION_DEBRIS, "beton kırığı",
        "Yıkımdan çıkan donatısı ayrılmış beton kırığı, dolgu ve alt temel malzemesi olarak uygun.",
        40.0, "ton", Cond.SCRAP),
    "glass_cullet": ("glass_shop", C.GLASS, "düz cam kırığı",
        "Cam kesiminden çıkan temiz düz cam kırıkları, renksiz, çerçevesiz.",
        3.0, "ton", Cond.SCRAP),
    "quarry_fines": ("debris_far", C.CONSTRUCTION_DEBRIS, "taş tozu ve mıcır",
        "Taş ocağı elek altı malzemesi ve ince mıcır, dolgu için uygun.",
        50.0, "ton", Cond.SCRAP),
    "waste_solvent": ("paint_shop", C.CHEMICAL, "kullanılmış tiner",
        "Boya hattı temizliğinden çıkan kullanılmış selülozik tiner, varillerde, geri kazanıma uygun.",
        800.0, "liter", Cond.SCRAP),
    "old_pcs": ("pc_repair", C.ELECTRONIC, "hurda bilgisayar ve anakart",
        "Onarılamayan masaüstü bilgisayar kasaları, anakartlar ve güç kaynakları.",
        0.6, "ton", Cond.USED_FUNCTIONAL),
}

# key: (business, category, subcategory, description, qty, unit, max_km)
NEEDS = {
    "furniture_wood": ("furniture", C.WOOD, "sert ağaç kesim artığı",
        "Mobilya üretiminde kullanmak üzere kurutulmuş sert ağaç kesim artığı arıyoruz, tercihen meşe veya kayın, düşük nem oranlı.",
        2.0, "ton", 50),
    "foundry_steel": ("foundry", C.METAL, "çelik hurdası",
        "Döküm sürecinde girdi olarak kullanılmak üzere temiz, karışık olmayan çelik hurda/talaş arıyoruz.",
        3.0, "ton", 120),
    "insulation_fiber": ("insulation", C.TEXTILE, "tekstil elyaf yalıtım girdisi",
        "Yalıtım malzemesi üretiminde hammadde olarak kullanılmak üzere pamuklu/doğal elyaf ağırlıklı tekstil artığı arıyoruz.",
        1.0, "ton", 60),
    "biogas_feedstock": ("biogas", C.ORGANIC, "biyogaz hammaddesi",
        "Biyogaz tesisimiz için yüksek organik içerikli, ambalajsız meyve, sebze ve gıda atığı arıyoruz.",
        30.0, "ton", 80),
    "animal_feed": ("livestock", C.ORGANIC, "hayvan yemi katkısı",
        "Besi hayvanları için yem katkısı olarak kullanılabilecek pancar küspesi veya gıda kalitesinde ekmek arıyoruz.",
        10.0, "ton", 60),
    "carbon_precursor": ("carbon", C.ORGANIC, "aktif karbon hammaddesi",
        "Aktif karbon üretimi için sert kabuklu, yüksek karbonlu biyokütle arıyoruz: çekirdek kabuğu, ceviz kabuğu vb.",
        5.0, "ton", 150),
    "recycled_polymer": ("plastic_recycler", C.PLASTIC, "PE geri dönüşüm girdisi",
        "Granül üretimi için temiz, tek tip polietilen (LDPE/HDPE) atık arıyoruz.",
        3.0, "ton", 120),
    "box_fiber": ("box_maker", C.PAPER_CARDBOARD, "geri dönüşüm kağıt hamuru girdisi",
        "Oluklu kutu üretiminde kullanmak üzere temiz ve kuru karton/kağıt atığı arıyoruz.",
        4.0, "ton", 40),
    "fill_aggregate": ("contractor", C.CONSTRUCTION_DEBRIS, "dolgu malzemesi",
        "Yol ve alt temel dolgusu için kırılmış beton, mıcır veya benzeri agrega arıyoruz.",
        35.0, "ton", 30),
    "wiping_rags": ("rags", C.TEXTILE, "endüstriyel silme bezi",
        "Endüstriyel silme bezi üretimi için emici pamuklu kumaş parçaları arıyoruz.",
        0.5, "ton", 30),
    "solvent_feed": ("solvent_recovery", C.CHEMICAL, "kullanılmış solvent",
        "Distilasyonla geri kazanım için kullanılmış tiner ve solvent kabul ediyoruz, lisanslı taşıma ile.",
        1000.0, "liter", 50),
    "ewaste_feed": ("ewaste", C.ELECTRONIC, "elektronik atık",
        "Lisanslı e-atık tesisimiz için bilgisayar, anakart ve güç kaynağı kabul ediyoruz.",
        1.0, "ton", 150),
}

# Matches to move along the lifecycle after matching, so committed and
# realized impact are visible in the demo: (material key, need key, status).
LIFECYCLE = [
    ("oak_offcuts", "furniture_wood", MatchStatus.COMPLETED),
    ("beet_pulp", "animal_feed", MatchStatus.ACCEPTED),
    ("stainless_chips", "foundry_steel", MatchStatus.COMPLETED),
]


def seed(verbose: bool = True, model_wait_seconds: float = 600) -> None:
    # Seeding is a one-off batch job, so unlike the API it is worth waiting
    # for the embedding model (first run downloads it) to get the best scores.
    if verbose:
        print("Loading semantic model (first run downloads it, this can take a few minutes)...")
    get_embedder(wait_seconds=model_wait_seconds)
    if verbose:
        print(f"Semantic backend: {similarity_backend()}\n")
    reset_db()
    db = SessionLocal()
    try:
        businesses = {
            key: Business(
                name=name,
                sector=sector,
                city="Elazığ" if region == "Elazığ" else "Malatya",
                region=region,
                latitude=lat,
                longitude=lng,
                contact_email=f"info@{key.replace('_', '')}.example.com",
            )
            for key, (name, sector, region, lat, lng) in BUSINESSES.items()
        }
        db.add_all(businesses.values())
        db.commit()

        materials = {
            key: Material(
                business_id=businesses[b].id, category=cat, subcategory=sub, description=desc,
                quantity_value=qty, quantity_unit=unit, condition=cond,
            )
            for key, (b, cat, sub, desc, qty, unit, cond) in MATERIALS.items()
        }
        needs = {
            key: MaterialNeed(
                business_id=businesses[b].id, category=cat, subcategory=sub, description=desc,
                quantity_value=qty, quantity_unit=unit, max_distance_km=km,
            )
            for key, (b, cat, sub, desc, qty, unit, km) in NEEDS.items()
        }
        db.add_all([*materials.values(), *needs.values()])
        db.commit()

        total = 0
        for need in needs.values():
            candidates = find_matches_for_need(db, need)
            for c in candidates:
                persist_match(db, c)
            total += len(candidates)
            if verbose:
                print(f"{need.business.name} ({need.category.value}): {len(candidates)} candidate(s)")
                for c in candidates:
                    print(f"    {c.final_score:.3f}  {c.material.business.name}  ({c.distance_km} km)")

        for mat_key, need_key, status in LIFECYCLE:
            match = (
                db.query(Match)
                .filter(Match.material_id == materials[mat_key].id, Match.need_id == needs[need_key].id)
                .one()
            )
            match.status = status
            locked = ListingStatus.CLAIMED if status == MatchStatus.COMPLETED else ListingStatus.MATCHED
            match.material.status = locked
            match.need.status = locked
        db.commit()

        if verbose:
            print(
                f"\nSeeded {len(businesses)} businesses, {len(materials)} materials, "
                f"{len(needs)} needs, {total} candidate matches."
            )
    finally:
        db.close()


if __name__ == "__main__":
    seed()
