import asyncio

import httpx
import pytest

from src.retention import BoundedTTLStore


class FakeClock:
    def __init__(self, now=0.0):
        self.now = now

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


def make_clock(now=0.0):
    return FakeClock(now)


def make_store(ttl=10, capacity=2, clock=None):
    return BoundedTTLStore(ttl_seconds=ttl, max_entries=capacity, clock=clock or make_clock())


def test_bounded_store_expires_entries_and_does_not_extend_ttl_on_read():
    clock = make_clock()
    store = make_store(ttl=10, capacity=2, clock=clock)
    store.set("a", {"value": 1})
    clock.advance(6)
    assert store.get("a") == {"value": 1}
    clock.advance(4)
    assert store.get("a") is None
    assert len(store) == 0


def test_bounded_store_evicts_least_recently_used_entry_over_capacity():
    clock = make_clock()
    store = make_store(ttl=60, capacity=2, clock=clock)
    store.set("a", 1)
    store.set("b", 2)
    assert store.get("a") == 1  # mark "a" as recently used
    store.set("c", 3)
    assert store.get("b") is None
    assert store.get("a") == 1
    assert store.get("c") == 3
    assert len(store) == 2


def test_bounded_store_replaces_values_and_prunes_and_clears():
    clock = make_clock()
    store = make_store(ttl=10, capacity=2, clock=clock)
    store.set("a", 1)
    store.set("a", 2)
    assert store.get("a") == 2
    clock.advance(11)
    store.set("b", 3)
    clock.advance(5)
    store.set("c", 4)
    clock.advance(6)
    assert store.prune() == 1  # "b" expired, "c" remains
    assert store.get("b") is None
    assert store.get("c") == 4
    assert store.delete("c") is True
    store.set("d", 5)
    store.clear()
    assert len(store) == 0


def test_bounded_store_rejects_invalid_limits():
    with pytest.raises(ValueError):
        BoundedTTLStore(0, 1)
    with pytest.raises(ValueError):
        BoundedTTLStore(1, 0)


def _result(commitment_id, transaction_id, merchant="Private Merchant"):
    transaction = {
        "transaction_id": transaction_id,
        "date": "2026-01-05",
        "description": merchant,
        "amount": 499.0,
        "direction": "debit",
        "payment_method": "card",
    }
    return {
        "transactions": [transaction],
        "commitments": [{
            "commitment_id": commitment_id,
            "merchant_id": "merchant_private",
            "merchant_display_name": merchant,
            "transaction_ids": [transaction_id],
            "transactions": [transaction],
        }],
    }


@pytest.fixture
def isolated_analysis_cache(monkeypatch):
    import src.neo4j_service as svc

    clock = make_clock()
    store = make_store(ttl=10, capacity=2, clock=clock)
    monkeypatch.setattr(svc, "_in_memory_store", store)
    monkeypatch.setattr(svc, "_get_driver", lambda: None)
    return svc, store, clock


def test_analysis_evidence_is_valid_until_ttl_expiry_then_released(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    svc.ingest_analysis("analysis-a", _result("commit-a", "txn-a"), user_id="usr_a")
    evidence = svc.get_commitment_evidence("analysis-a", "commit-a", user_id="usr_a")
    assert evidence["graph_available"] is True
    assert evidence["source"] == "memory"
    assert len(evidence["supporting_transactions"]) == 1
    assert len(store) == 1

    clock.advance(11)
    expired = svc.get_commitment_evidence("analysis-a", "commit-a", user_id="usr_a")
    assert expired["graph_available"] is False
    assert "supporting_transactions" not in expired
    assert len(store) == 0


def test_expired_private_analysis_cannot_fall_back_to_demo_evidence(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    from src.api import load_commitments

    demo_commitment = load_commitments()[0]["commitment_id"]
    svc.ingest_analysis("analysis-private", _result("commit-private", "txn-private"))
    clock.advance(11)
    assert store.get("analysis-private") is None
    result = svc.get_commitment_evidence("analysis-private", demo_commitment)
    assert result["graph_available"] is False


def test_unknown_analysis_ids_never_receive_bundled_demo_evidence(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    from src.api import load_commitments

    demo_commitment = load_commitments()[0]["commitment_id"]
    for unknown in ("unknown-analysis", "default", "synthetic", " demo "):
        result = svc.get_commitment_evidence(unknown, demo_commitment)
        assert result["graph_available"] is False
        assert store.get(unknown) is None


def test_explicit_demo_analysis_still_returns_synthetic_evidence(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    from src.api import load_commitments

    demo_commitment = load_commitments()[0]
    result = svc.get_commitment_evidence("demo", demo_commitment["commitment_id"])
    assert result["graph_available"] is True
    assert result["source"] == "demo"
    assert result["commitment_id"] == demo_commitment["commitment_id"]
    assert len(result["supporting_transactions"]) == len(demo_commitment["transaction_ids"])
    assert len(store) == 1  # demo fixture cache is bounded too
    clock.advance(11)
    assert store.get("demo") is None
    reloaded = svc.get_commitment_evidence("demo", demo_commitment["commitment_id"])
    assert reloaded["graph_available"] is True


def test_analysis_cache_capacity_evicts_oldest_and_keeps_analyses_isolated(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    svc.ingest_analysis("analysis-a", _result("commit-a", "txn-a"), user_id="usr_a")
    svc.ingest_analysis("analysis-b", _result("commit-b", "txn-b"), user_id="usr_b")
    svc.ingest_analysis("analysis-c", _result("commit-c", "txn-c"), user_id="usr_c")
    assert len(store) == 2
    # Least-recently-used "analysis-a" was evicted when "analysis-c" arrived.
    assert svc.get_commitment_evidence("analysis-a", "commit-a", user_id="usr_a")["graph_available"] is False
    assert svc.get_commitment_evidence("analysis-b", "commit-b", user_id="usr_b")["graph_available"] is True
    assert svc.get_commitment_evidence("analysis-c", "commit-c", user_id="usr_c")["graph_available"] is True
    # Different analyses cannot read each other's commitments.
    assert svc.get_commitment_evidence("analysis-b", "commit-c", user_id="usr_b")["graph_available"] is False
    assert svc.get_commitment_evidence("analysis-c", "commit-b", user_id="usr_c")["graph_available"] is False


def test_private_analysis_evidence_is_scoped_to_its_owner(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    svc.ingest_analysis("analysis-owner", _result("commit-owner", "txn-owner"), user_id="usr_owner")

    assert svc.get_commitment_evidence("analysis-owner", "commit-owner", user_id="usr_owner")["graph_available"] is True
    assert svc.get_commitment_evidence("analysis-owner", "commit-owner", user_id="usr_other")["graph_available"] is False
    assert svc.get_commitment_evidence("analysis-owner", "commit-owner")["graph_available"] is False
    # A rejected lookup does not evict or alter the owner's valid evidence.
    assert svc.get_commitment_evidence("analysis-owner", "commit-owner", user_id="usr_owner")["graph_available"] is True


def test_reingest_replaces_data_refreshes_ttl_and_explicit_cleanup_removes_entry(isolated_analysis_cache):
    svc, store, clock = isolated_analysis_cache
    svc.ingest_analysis("analysis-a", _result("commit-a", "txn-a", "First Merchant"))
    clock.advance(6)
    svc.ingest_analysis("analysis-a", _result("commit-a", "txn-a", "Updated Merchant"))
    clock.advance(6)
    result = svc.get_commitment_evidence("analysis-a", "commit-a")
    assert result["graph_available"] is True
    assert result["merchant"]["display_name"] == "Updated Merchant"

    assert svc.release_analysis("analysis-a") is True
    assert svc.get_commitment_evidence("analysis-a", "commit-a")["graph_available"] is False

    svc.ingest_analysis("analysis-b", _result("commit-b", "txn-b"))
    svc.clear_analysis_cache()
    assert len(store) == 0


def _graph_request(app, method, path, params=None, json=None, headers=None):
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
            return await client.request(method, path, params=params, json=json, headers=headers)

    return asyncio.run(request())


def test_graph_evidence_endpoint_returns_503_for_unknown_or_expired_analysis_and_200_for_demo(monkeypatch):
    import src.neo4j_service as svc
    from src.api import app, load_commitments

    clock = make_clock()
    store = make_store(ttl=10, capacity=2, clock=clock)
    monkeypatch.setattr(svc, "_in_memory_store", store)
    monkeypatch.setattr(svc, "_get_driver", lambda: None)
    demo_id = load_commitments()[0]["commitment_id"]

    for unknown in ("unknown-analysis-123", "default", "synthetic"):
        response = _graph_request(app, "GET", f"/api/graph/commitment/{demo_id}/evidence", {"analysis_id": unknown})
        assert response.status_code == 503, (unknown, response.text)

    demo = _graph_request(app, "GET", f"/api/graph/commitment/{demo_id}/evidence", {"analysis_id": "demo"})
    assert demo.status_code == 200
    assert demo.json()["source"] == "demo"

    svc.ingest_analysis("private-uuid", _result("commit-private", "txn-private"))
    ok = _graph_request(app, "GET", "/api/graph/commitment/commit-private/evidence", {"analysis_id": "private-uuid"})
    assert ok.status_code == 200
    assert ok.json()["source"] == "memory"
    clock.advance(11)
    expired = _graph_request(app, "GET", "/api/graph/commitment/commit-private/evidence", {"analysis_id": "private-uuid"})
    assert expired.status_code == 503
    assert "supporting_transactions" not in expired.text


@pytest.fixture
def isolated_classification_cache(monkeypatch):
    import src.graph_routes as graph_routes

    clock = make_clock()
    store = make_store(ttl=10, capacity=2, clock=clock)
    monkeypatch.setattr(graph_routes, "_classifications", store)
    return graph_routes, store, clock


@pytest.fixture
def roomy_classification_cache(monkeypatch):
    import src.graph_routes as graph_routes

    clock = make_clock()
    store = make_store(ttl=10, capacity=8, clock=clock)
    monkeypatch.setattr(graph_routes, "_classifications", store)
    return graph_routes, store, clock


def test_classifications_are_scoped_by_analysis_expire_and_obey_capacity(isolated_classification_cache):
    from src.api import app

    _, store, clock = isolated_classification_cache

    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-1/classify", {"analysis_id": "analysis-a"},
        {"expense_category": "business"},
    ).status_code == 200
    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-2/classify", {"analysis_id": "analysis-b"},
        {"expense_category": "personal"},
    ).status_code == 200

    listed_a = _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-a"})
    assert listed_a.status_code == 200
    assert [item["commitment_id"] for item in listed_a.json()["commitments"]] == ["commit-1"]
    summary_b = _graph_request(app, "GET", "/api/graph/summary/business", {"analysis_id": "analysis-b"})
    assert summary_b.json()["total_business_commitments"] == 0
    # The top-level summary alias shares the same scoped state.
    assert _graph_request(app, "GET", "/api/summary/business", {"analysis_id": "analysis-a"}).json()["total_business_commitments"] == 1

    # Capacity is 2, so the oldest classification is evicted.
    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-3/classify", {"analysis_id": "analysis-c"},
        {"expense_category": "business"},
    ).status_code == 200
    assert len(store) == 2
    remaining = [
        item["commitment_id"]
        for item in _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-a"}).json()["commitments"]
    ]
    assert remaining == []
    assert _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-c"}).json()["count"] == 1

    # TTL expiry removes classifications; reads never return stale entries.
    clock.advance(11)
    assert _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-c"}).json()["count"] == 0
    assert len(store) == 0


def test_authenticated_classifications_are_isolated_from_anonymous_scope(roomy_classification_cache):
    from src.api import app
    from src.auth import create_token

    token = create_token("usr_scope_a", "scope-a@example.com")
    other_token = create_token("usr_scope_b", "scope-b@example.com")
    headers_a = {"Authorization": f"Bearer {token}"}
    headers_b = {"Authorization": f"Bearer {other_token}"}

    response = _graph_request(
        app, "POST", "/api/graph/commitment/commit-shared/classify", {"analysis_id": "analysis-shared"},
        {"expense_category": "personal"}, headers=headers_a,
    )
    assert response.status_code == 200
    assert response.json() == {
        "commitment_id": "commit-shared", "expense_category": "personal", "analysis_id": "analysis-shared",
    }
    # Same key from another owner or anonymous scope must not overwrite or see it.
    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-shared/classify", {"analysis_id": "analysis-shared"},
        {"expense_category": "business"}, headers=headers_b,
    ).status_code == 200
    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-shared/classify", {"analysis_id": "analysis-shared"},
        {"expense_category": "business"},
    ).status_code == 200

    listed_a = _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-shared"}, headers=headers_a).json()
    listed_b = _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-shared"}, headers=headers_b).json()
    listed_anon = _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-shared"}).json()
    assert [(i["expense_category"], i["commitment_id"]) for i in listed_a["commitments"]] == [("personal", "commit-shared")]
    assert [(i["expense_category"], i["commitment_id"]) for i in listed_b["commitments"]] == [("business", "commit-shared")]
    assert [(i["expense_category"], i["commitment_id"]) for i in listed_anon["commitments"]] == [("business", "commit-shared")]
    assert _graph_request(app, "GET", "/api/graph/summary/business", {"analysis_id": "analysis-shared"}, headers=headers_a).json()["total_business_commitments"] == 0
    assert _graph_request(app, "GET", "/api/graph/summary/business", {"analysis_id": "analysis-shared"}, headers=headers_b).json()["total_business_commitments"] == 1
    assert _graph_request(app, "GET", "/api/graph/summary/business", {"analysis_id": "analysis-shared"}).json()["total_business_commitments"] == 1


def test_release_and_clear_classifications(roomy_classification_cache):
    from src.api import app
    import src.graph_routes as graph_routes

    for analysis_id, commitment_id in (("analysis-a", "commit-1"), ("analysis-a", "commit-2")):
        assert _graph_request(
            app, "POST", f"/api/graph/commitment/{commitment_id}/classify", {"analysis_id": analysis_id},
            {"expense_category": "business"},
        ).status_code == 200
    assert graph_routes.release_classifications("analysis-a") == 2
    assert _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-a"}).json()["count"] == 0

    assert _graph_request(
        app, "POST", "/api/graph/commitment/commit-3/classify", {"analysis_id": "analysis-b"},
        {"expense_category": "business"},
    ).status_code == 200
    assert _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-b"}).json()["count"] == 1
    graph_routes.clear_classification_cache()
    assert _graph_request(app, "GET", "/api/graph/commitments/classified", {"analysis_id": "analysis-b"}).json()["count"] == 0
