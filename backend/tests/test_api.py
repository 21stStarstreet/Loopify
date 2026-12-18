def _first_proposed(client):
    return next(m for m in client.get("/matches/").json() if m["status"] == "proposed")


def test_health_reports_backend(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["similarity_backend"] == "tfidf"


def test_validation_rejects_bad_input(client):
    assert client.post("/businesses/", json={"name": "", "sector": "x", "city": "y", "latitude": 1, "longitude": 1}).status_code == 422
    assert client.post("/businesses/", json={"name": "a", "sector": "x", "city": "y", "latitude": 99, "longitude": 1}).status_code == 422
    assert client.post("/materials/", json={"business_id": 1, "category": "wood", "description": "x", "quantity_value": -1, "quantity_unit": "ton", "condition": "offcut"}).status_code == 422


def test_rerunning_the_matcher_does_not_duplicate_matches(client):
    before = len(client.get("/matches/").json())
    for _ in range(3):
        assert client.post("/needs/1/find-matches").status_code == 200
    assert len(client.get("/matches/").json()) == before


def test_match_lifecycle_and_listing_side_effects(client):
    match = _first_proposed(client)
    mid = match["id"]

    assert client.patch(f"/matches/{mid}/status", json={"status": "completed"}).status_code == 409

    accepted = client.patch(f"/matches/{mid}/status", json={"status": "accepted"}).json()
    assert accepted["material"]["status"] == "matched" and accepted["need"]["status"] == "matched"

    completed = client.patch(f"/matches/{mid}/status", json={"status": "completed"}).json()
    assert completed["material"]["status"] == "claimed"

    assert client.patch(f"/matches/{mid}/status", json={"status": "declined"}).status_code == 409


def test_cancelling_an_accepted_match_reopens_the_listings(client):
    mid = _first_proposed(client)["id"]
    client.patch(f"/matches/{mid}/status", json={"status": "accepted"})
    cancelled = client.patch(f"/matches/{mid}/status", json={"status": "declined"}).json()
    assert cancelled["material"]["status"] == "listed" and cancelled["need"]["status"] == "listed"


def test_impact_summary_never_exceeds_naive_sum_and_is_consistent(client):
    summary = client.get("/matches/summary/impact").json()
    matches = client.get("/matches/").json()
    naive = sum(m["tons_diverted"] for m in matches if m["status"] != "declined")
    assert summary["potential"]["tons_diverted"] <= naive
    assert summary["realized"]["matches"] <= summary["committed"]["matches"] <= summary["potential"]["matches"]


def test_every_match_is_explained(client):
    for m in client.get("/matches/").json():
        assert m["reasons"], m["id"]


def test_regulated_streams_are_flagged(client):
    flagged = [m for m in client.get("/matches/").json() if m["material"]["category"] in ("chemical", "electronic")]
    assert flagged and all(m["compliance_note"] for m in flagged)


def test_screening_endpoint(client):
    report = client.get("/needs/1/screening").json()
    assert report["screened"] == report["proposed"] + sum(report["ruled_out"].values())
    assert client.get("/needs/999/screening").status_code == 404


def test_supply_side_endpoint(client):
    created = client.post("/materials/", json={
        "business_id": 4, "category": "wood", "subcategory": "meşe kesim artığı",
        "description": "Kurutulmuş meşe ve kayın kesim artıkları, mobilya üretimine uygun",
        "quantity_value": 1.5, "quantity_unit": "ton", "condition": "offcut",
    }).json()
    proposals = client.post(f"/materials/{created['id']}/find-matches").json()
    assert isinstance(proposals, list)
    assert client.post("/materials/999/find-matches").status_code == 404


def test_materials_search(client):
    results = client.get("/materials/", params={"q": "çelik"}).json()
    assert results and all("çelik" in (r["description"] + (r["subcategory"] or "")).lower() for r in results)


def test_a_need_cannot_be_filled_twice(client):
    # Two proposals for the same need: once one is accepted, the other can't be.
    matches = client.get("/matches/").json()
    by_need = {}
    for m in matches:
        if m["status"] == "proposed" and m["need"]["status"] == "listed":
            by_need.setdefault(m["need_id"], []).append(m["id"])
    need_id, ids = next((n, i) for n, i in by_need.items() if len(i) >= 2)
    assert client.patch(f"/matches/{ids[0]}/status", json={"status": "accepted"}).status_code == 200
    second = client.patch(f"/matches/{ids[1]}/status", json={"status": "accepted"})
    assert second.status_code == 409
