from datetime import timedelta
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from src.ingestion.loader import ingest_months, load_fixture
from src.memory.analyzer import reflect_trajectory
from src.memory.client import HindsightClient
from src.schemas import CompetitorSignal

app = FastAPI(title="Competitive Intelligence Agent API", version="0.1.0")

class ReplayRequest(BaseModel):
    month_limit: int = Field(default=6, ge=1, le=6)

def _month_limited_signals(month_limit: int) -> list[CompetitorSignal]:
    signals = load_fixture()
    months = sorted({(s.occurred_on.year, s.occurred_on.month) for s in signals})
    allowed = set(months[:month_limit])
    return [s for s in signals if (s.occurred_on.year, s.occurred_on.month) in allowed]

@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "competitive-intelligence-agent"}

@app.post("/api/ingest")
def ingest() -> dict[str, int | str]:
    events = list(ingest_months())
    return {"status": "ok", "ingested": len(events)}

@app.post("/api/replay-fixture")
def replay_fixture(request: ReplayRequest) -> dict[str, int | str]:
    selected = _month_limited_signals(request.month_limit)
    client = HindsightClient()
    for signal in selected:
        from src.memory.retainer import retain_signal
        retain_signal(signal, client)
    return {"status": "ok", "month_limit": request.month_limit, "replayed": len(selected)}

@app.post("/api/compare")
def compare() -> dict[str, object]:
    signals = load_fixture()
    cutoff = max(s.occurred_on for s in signals) - timedelta(days=7)
    baseline = [s for s in signals if s.occurred_on >= cutoff]
    client = HindsightClient()
    for signal in signals:
        from src.memory.retainer import retain_signal
        retain_signal(signal, client)
    competitors = sorted({s.competitor for s in signals})
    reflections = {name: reflect_trajectory(name, client) for name in competitors}
    return {"baseline_7_day": {"signal_count": len(baseline), "signals": baseline}, "hindsight_6_month": {"signal_count": len(signals), "reflections": reflections}}

