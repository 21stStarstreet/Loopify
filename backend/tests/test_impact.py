import math

from app.impact import (
    DISPOSAL_EMISSIONS_KG_CO2E_PER_TON,
    TRANSPORT_EMISSIONS_KG_CO2E_PER_TON_KM,
    estimate_impact,
    haversine_distance_km,
    to_tons,
)
from app.models import MaterialCategory


def test_haversine_one_degree_of_latitude_is_about_111_km():
    assert math.isclose(haversine_distance_km(38.0, 38.0, 39.0, 38.0), 111.19, rel_tol=1e-3)


def test_haversine_is_zero_for_same_point():
    assert haversine_distance_km(38.35, 38.31, 38.35, 38.31) == 0


def test_unit_conversion():
    assert to_tons(1500, "kg") == 1.5
    assert to_tons(2, "ton") == 2
    assert to_tons(2, "TON") == 2


def test_net_co2e_subtracts_transport_emissions():
    result = estimate_impact(MaterialCategory.METAL, 2, "ton", 50)
    expected = 2 * DISPOSAL_EMISSIONS_KG_CO2E_PER_TON[MaterialCategory.METAL] - 2 * 50 * TRANSPORT_EMISSIONS_KG_CO2E_PER_TON_KM
    assert result["estimated_co2e_saved_kg"] == round(expected, 2)
    assert result["tons_diverted"] == 2


def test_long_haul_can_make_a_low_value_material_net_negative():
    # Construction debris saves little per ton; trucking it 1000 km should
    # show up as a net loss rather than being silently claimed as a win.
    result = estimate_impact(MaterialCategory.CONSTRUCTION_DEBRIS, 10, "ton", 1000)
    assert result["estimated_co2e_saved_kg"] < 0
