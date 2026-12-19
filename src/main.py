import json
from pathlib import Path
from fastapi import FastAPI
from src.schemas import CompareRequest, CompareResponse, CompetitorSignal, ReflectResponse

FIXTURE = Path(__file__).resolve().parents[1] / "data" / "fixtures" / "six_month_competitors.json"
app = FastAPI(title="Competitive Intelligence Agent", version="0.1.0")

def load_signals() -> list[CompetitorSignal]:
    return [CompetitorSignal.model_validate(x) for x in json.loads(FIXTURE.read_text(encoding="utf-8"))["events"]]

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "mode": "offline-fixtures"}

@app.post("/compare", response_model=CompareResponse)
def compare(request: CompareRequest) -> CompareResponse:
    signals = load_signals()
    if request.competitors: signals = [s for s in signals if s.competitor in request.competitors]
    if request.since: signals = [s for s in signals if s.occurred_on >= request.since]
    if request.signal_types: signals = [s for s in signals if s.signal_type in request.signal_types]
    return CompareResponse(signals=signals, summary=f"Found {len(signals)} competitive signals.")

@app.post("/reflect", response_model=ReflectResponse)
def reflect() -> ReflectResponse:
    signals = load_signals()
    return ReflectResponse(bank="competitive-intelligence", signal_count=len(signals), reflection="Hiring signals preceded messaging and pricing changes in the fixture window.")

