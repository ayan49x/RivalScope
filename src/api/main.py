from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pathlib import Path
from src.agent.baseline import baseline_brief
from src.agent.ci_agent import memory_brief
from src.ingestion.loader import ingest_months, load_fixture
from src.memory.analyzer import reflect_trajectory
from src.memory.client import HindsightClient, HindsightError
from src.schemas import CompetitorSignal

app = FastAPI(title="Competitive Intelligence Agent API", version="0.1.0")
WEB = Path(__file__).resolve().parents[2] / "web"

@app.exception_handler(HindsightError)
async def hindsight_error_handler(_request: Request, exc: HindsightError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"error": "hindsight_unavailable", "detail": str(exc)})

class ReplayRequest(BaseModel):
    month_limit: int = Field(default=6, ge=1, le=6)

class ReflectRequest(BaseModel):
    competitor: str
    query: str = Field(min_length=1)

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
def compare(competitor: str | None = None) -> dict[str, object]:
    signals = load_fixture()
    client = HindsightClient()
    for signal in signals:
        from src.memory.retainer import retain_signal
        retain_signal(signal, client)
    if competitor:
        signals = [s for s in signals if s.competitor == competitor]
    competitors = sorted({s.competitor for s in signals})
    baseline = baseline_brief(signals)
    reflections = {name: memory_brief(name, signals, client) for name in competitors}
    return {"baseline_7_day": baseline, "hindsight_6_month": {"signal_count": len(signals), "reflections": reflections}}

@app.get("/api/evidence")
def evidence(competitor: str | None = None, signal_type: str | None = None) -> dict[str, object]:
    signals = load_fixture()
    if competitor:
        signals = [s for s in signals if s.competitor == competitor]
    if signal_type:
        signals = [s for s in signals if s.signal_type.value == signal_type]
    return {"signals": signals, "count": len(signals)}

@app.post("/api/reflect")
def reflect(request: ReflectRequest) -> dict[str, object]:
    signals = [s for s in load_fixture() if s.competitor == request.competitor]
    client = HindsightClient()
    from src.memory.retainer import retain_signal
    for signal in signals:
        retain_signal(signal, client)
    return {"competitor": request.competitor, "query": request.query, "reflection": reflect_trajectory(request.competitor, client, request.query)}

@app.get("/")
def home() -> FileResponse:
    return FileResponse(WEB / "index.html")

# Keep mounts after every /api/* route. The explicit prefix prevents asset
# requests from being captured by the root handler.
app.mount("/static", StaticFiles(directory=WEB), name="static")

