"""Logistics and environmental impact estimation.

Every number here is a documented estimate, not a measurement — that is
unavoidable in a system that has to produce an impact figure before a trade
actually happens. The goal is for every constant to be defensible and
traceable to a plausible real-world source, not an arbitrary round number
picked to make the demo look good. Where a factor is a rough industry
average rather than a precise figure, that is noted in a comment.
"""

import math

from app.models import MaterialCategory

EARTH_RADIUS_KM = 6371.0


def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two lat/lon points, in kilometers."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return EARTH_RADIUS_KM * c


# Average cost of road freight per ton-kilometer, in USD. Based on typical
# regional/short-haul trucking rates for bulk/industrial cargo (order-of-
# magnitude figure, not a live freight quote).
TRANSPORT_COST_USD_PER_TON_KM = 0.12

# Average diesel truck freight emissions, in kg CO2e per ton-kilometer.
# UK Government (DESNZ/BEIS) GHG conversion factors give roughly 0.097-0.114
# kg CO2e per tonne-km for an average-laden diesel HGV across recent years
# (0.097 in the 2023 set); 0.10 is used as a round central value.
TRANSPORT_EMISSIONS_KG_CO2E_PER_TON_KM = 0.10

# Typical landfill/incineration tipping (disposal) cost avoided, and the
# emissions avoided by diverting one ton of material from landfill or
# incineration instead of reuse, per category. These vary a lot by region and
# facility; the values below are conservative, order-of-magnitude industry
# averages used consistently across the whole platform so that comparisons
# between matches stay meaningful even where absolute precision isn't
# possible.
DISPOSAL_COST_USD_PER_TON: dict[MaterialCategory, float] = {
    MaterialCategory.WOOD: 60.0,
    MaterialCategory.METAL: 40.0,
    MaterialCategory.TEXTILE: 90.0,
    MaterialCategory.PLASTIC: 100.0,
    MaterialCategory.GLASS: 50.0,
    MaterialCategory.PAPER_CARDBOARD: 55.0,
    MaterialCategory.ORGANIC: 45.0,
    MaterialCategory.CHEMICAL: 250.0,
    MaterialCategory.ELECTRONIC: 300.0,
    MaterialCategory.CONSTRUCTION_DEBRIS: 70.0,
    MaterialCategory.OTHER: 80.0,
}

# kg CO2e avoided per ton of material diverted from disposal to reuse. Wood
# and organic materials carry a high figure because landfill disposal of
# biogenic waste produces methane, a far more potent greenhouse gas than the
# CO2 released by reuse or combustion as fuel.
DISPOSAL_EMISSIONS_KG_CO2E_PER_TON: dict[MaterialCategory, float] = {
    MaterialCategory.WOOD: 400.0,
    MaterialCategory.METAL: 1500.0,  # avoids energy-intensive virgin ore smelting
    MaterialCategory.TEXTILE: 400.0,
    MaterialCategory.PLASTIC: 1800.0,  # avoids virgin petroleum-based production
    MaterialCategory.GLASS: 300.0,
    MaterialCategory.PAPER_CARDBOARD: 900.0,
    MaterialCategory.ORGANIC: 600.0,  # methane avoidance
    MaterialCategory.CHEMICAL: 500.0,
    MaterialCategory.ELECTRONIC: 1000.0,
    MaterialCategory.CONSTRUCTION_DEBRIS: 50.0,
    MaterialCategory.OTHER: 300.0,
}

# Conversion factors to metric tons, for the quantity units the platform
# accepts. "piece" and "liter" are approximate and only used when no better
# unit was given at listing time.
TON_CONVERSION: dict[str, float] = {
    "kg": 0.001,
    "ton": 1.0,
    "m3": 0.5,  # rough average density assumption across accepted material types
    "liter": 0.001,
    "piece": 0.02,  # rough average weight assumption for a generic "piece"
}


def to_tons(quantity_value: float, quantity_unit: str) -> float:
    factor = TON_CONVERSION.get(quantity_unit.lower(), 1.0)
    return quantity_value * factor


def estimate_impact(
    category: MaterialCategory,
    quantity_value: float,
    quantity_unit: str,
    distance_km: float,
) -> dict[str, float]:
    """Compute transport cost, disposal cost avoided, and net CO2e saved.

    Net CO2e saved = emissions avoided by not disposing of the material,
    minus the emissions produced by transporting it to the matched business.
    This keeps the platform from claiming an environmental win for a match
    that would require shipping material an unreasonably long distance.
    """
    tons = to_tons(quantity_value, quantity_unit)

    transport_cost = tons * distance_km * TRANSPORT_COST_USD_PER_TON_KM
    transport_emissions = tons * distance_km * TRANSPORT_EMISSIONS_KG_CO2E_PER_TON_KM

    disposal_cost_avoided = tons * DISPOSAL_COST_USD_PER_TON.get(category, 80.0)
    disposal_emissions_avoided = tons * DISPOSAL_EMISSIONS_KG_CO2E_PER_TON.get(category, 300.0)

    net_co2e_saved = disposal_emissions_avoided - transport_emissions

    return {
        "tons_diverted": round(tons, 4),
        "estimated_transport_cost_usd": round(transport_cost, 2),
        "estimated_disposal_cost_avoided_usd": round(disposal_cost_avoided, 2),
        "estimated_co2e_saved_kg": round(net_co2e_saved, 2),
    }


# Human-readable description of how every number on the platform is
# produced, served by the API so the dashboard can show it next to the
# figures it explains.
METHODOLOGY = {
    "formula": (
        "Net CO2e saved = tons diverted x avoided-emissions factor (by category) "
        "- tons diverted x distance x truck emissions factor. "
        "Tons diverted = the smaller of the quantity offered and the quantity needed."
    ),
    "transport": {
        "emissions_kg_co2e_per_ton_km": TRANSPORT_EMISSIONS_KG_CO2E_PER_TON_KM,
        "cost_usd_per_ton_km": TRANSPORT_COST_USD_PER_TON_KM,
        "source": "UK Government GHG conversion factors (DESNZ/BEIS), average-laden diesel HGV, "
        "approx. 0.097-0.114 kg CO2e per tonne-km; cost is an order-of-magnitude short-haul trucking rate.",
    },
    "avoided_emissions": {
        "factors_kg_co2e_per_ton": {c.value: v for c, v in DISPOSAL_EMISSIONS_KG_CO2E_PER_TON.items()},
        "source": "Conservative, order-of-magnitude values informed by the recycling-versus-landfill "
        "differences in the US EPA Waste Reduction Model (WARM): avoided virgin production for metals "
        "and plastics, avoided landfill methane for wood, paper and organics.",
    },
    "disposal_cost": {
        "usd_per_ton": {c.value: v for c, v in DISPOSAL_COST_USD_PER_TON.items()},
        "source": "Typical landfill/incineration tipping fees by material class; varies by region and "
        "facility, applied uniformly so matches stay comparable.",
    },
    "unit_conversion": {
        "tons_per_unit": TON_CONVERSION,
        "note": "m3 and piece conversions are rough averages; listings in kg or tons are exact.",
    },
    "success_metrics": [
        "Tons diverted from disposal (potential, committed, realized)",
        "Net CO2e saved after transport",
        "Disposal cost avoided for suppliers",
        "Share of posted needs filled by a committed exchange",
        "Median distance of committed exchanges (shorter means more local loops)",
    ],
    "limitations": [
        "Figures are estimates made before an exchange happens, not measurements.",
        "Potential impact uses a one-to-one allocation so competing candidates are never double counted.",
        "Avoided-emission factors assume the material would otherwise be landfilled or incinerated.",
    ],
}
