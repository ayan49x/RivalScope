from fastapi.testclient import TestClient
import os
import pytest
from src.api.main import app

client = TestClient(app)

@pytest.fixture(autouse=True)
def offline_hindsight(monkeypatch):
    monkeypatch.setenv("HINDSIGHT_DRY_RUN", "true")

def test_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"

def test_ingest() -> None:
    response = client.post("/api/ingest")
    assert response.status_code == 200
    assert response.json()["ingested"] == 24

def test_replay_fixture_month_limit() -> None:
    response = client.post("/api/replay-fixture", json={"month_limit": 1})
    assert response.status_code == 200
    assert response.json()["month_limit"] == 1
    assert response.json()["replayed"] > 0

def test_compare_has_baseline_and_agent() -> None:
    response = client.post("/api/compare")
    assert response.status_code == 200
    body = response.json()
    assert body["baseline_7_day"]["signal_count"] > 0
    assert body["hindsight_6_month"]["signal_count"] == 24

def test_replay_month_limit_is_bounded() -> None:
    response = client.post("/api/replay-fixture", json={"month_limit": 7})
    assert response.status_code == 422

@pytest.mark.integration
def test_live_health_requires_opt_in() -> None:
    if os.getenv("HINDSIGHT_LIVE_TESTS") != "1":
        pytest.skip("Set HINDSIGHT_LIVE_TESTS=1 to enable live Hindsight tests")
    from src.memory.client import HindsightClient
    assert HindsightClient().settings.hindsight_base_url == "https://api.hindsight.vectorize.io"

