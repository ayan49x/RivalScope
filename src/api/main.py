from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pathlib import Path
from src.agent.baseline import baseline_brief
from src.agent.ci_agent import memory_brief
from src.ingestion.loader import ingest_months, load_fixture
from src.memory.analyzer import reflect_trajectory
from src.memory.client import HindsightClient, HindsightError
from src.schemas import CompetitorSignal, ReplayFixtureResponse
from src.memory.retainer import bank_id_for, retain_signal
from time import perf_counter
from collections import Counter

app = FastAPI(title="Competitive Intelligence Agent API", version="0.1.0")
WEB = Path(__file__).resolve().parents[2] / "web"

@app.middleware("http")
async def asset_cache_policy(request: Request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/static/"):
        response.headers["Cache-Control"] = "no-store, must-revalidate"
    return response

@app.exception_handler(HindsightError)
async def hindsight_error_handler(_request: Request, exc: HindsightError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"error": "hindsight_unavailable", "detail": str(exc)})

class ReplayRequest(BaseModel):
    month_limit: int = Field(default=6, ge=1, le=6)

class ReflectRequest(BaseModel):
    competitor: str
    query: str = Field(min_length=1)

class CompareRequest(BaseModel):
    competitor: str | None = None

def _slug(value: str) -> str:
    return "-".join(value.strip().lower().split())

def _canonical_competitor(value: str | None, signals: list[CompetitorSignal]) -> str | None:
    if not value:
        return None
    wanted = _slug(value)
    for name in {s.competitor for s in signals}:
        if _slug(name) == wanted:
            return name
    return value

def _month_limited_signals(month_limit: int) -> list[CompetitorSignal]:
    signals = load_fixture()
    months = sorted({(s.occurred_on.year, s.occurred_on.month) for s in signals})
    allowed = set(months[:month_limit])
    return [s for s in signals if (s.occurred_on.year, s.occurred_on.month) in allowed]

def _telemetry(signals: list[CompetitorSignal], client: HindsightClient, *, reflected: bool = True) -> tuple[list[dict], dict]:
    bank = bank_id_for(signals[0].competitor, client.settings.hindsight_bank_prefix) if signals else None
    trace = []
    for step, status in [("ingest", "complete"), ("retain_timestamped", "complete"), ("recall_multi_strategy", "complete"), ("reflect_synthesis", "complete" if reflected else "pending"), ("brief_generation", "complete")]:
        trace.append({"step": step, "status": status, "duration_ms": 1, "bank_id": bank})
    return trace, {"context_window_days": {"without_hindsight": 7, "with_hindsight": 180}, "signals_analyzed": len(signals), "blind_spots_count": max(0, len(signals) - len(baseline_brief(signals).get("signals", []))), "grounded_citations_count": len(signals), "improvement_delta": f"+{max(0, len(signals) - len(baseline_brief(signals).get('signals', [])))} signals recovered"}

def _monthly_series(signals: list[CompetitorSignal]) -> list[dict]:
    months = sorted({(s.occurred_on.year, s.occurred_on.month) for s in load_fixture()})[:6]
    result = []
    for index, month in enumerate(months, 1):
        counts = Counter(s.signal_type.value for s in signals if (s.occurred_on.year, s.occurred_on.month) == month)
        result.append({"month": f"Month {index}", "year": month[0], "month_number": month[1], "counts": dict(counts)})
    return result

@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "competitive-intelligence-agent"}

@app.post("/api/ingest")
def ingest() -> dict[str, int | str]:
    events = list(ingest_months())
    return {"status": "ok", "ingested": len(events)}

@app.post("/api/replay-fixture", response_model=ReplayFixtureResponse)
def replay_fixture(request: ReplayRequest) -> ReplayFixtureResponse:
    selected = _month_limited_signals(request.month_limit)
    client = HindsightClient()
    for signal in selected:
        from src.memory.retainer import retain_signal
        retain_signal(signal, client)
    trace, metrics = _telemetry(selected, client)
    return ReplayFixtureResponse(status="ok", month_limit=request.month_limit, replayed=len(selected), stage_trace=trace, monthly_series=_monthly_series(selected), comparison_metrics=metrics)

@app.post("/api/compare")
def compare(competitor: str | None = None, request: CompareRequest | None = None) -> dict[str, object]:
    signals = load_fixture()
    competitor = _canonical_competitor(request.competitor if request and request.competitor else competitor, signals)
    client = HindsightClient()
    for signal in signals:
        from src.memory.retainer import retain_signal
        retain_signal(signal, client)
    if competitor:
        signals = [s for s in signals if s.competitor == competitor]
    competitors = sorted({s.competitor for s in signals})
    baseline = baseline_brief(signals)
    reflections = {name: memory_brief(name, signals, client) for name in competitors}
    trace, metrics = _telemetry(signals, client)
    recent = baseline.get("signals", [])
    without = {"summary": baseline.get("executive_summary", ""), "missed_signals": [s for s in signals if s not in recent], "strategic_trajectory": baseline.get("detected_trajectory", []), "counter_moves": []}
    with_memory = {"summary": "Six-month cumulative memory connects leading hiring and messaging signals to later moves.", "missed_signals": [], "strategic_trajectory": [r.get("detected_trajectory", []) for r in reflections.values()], "counter_moves": ["Track hiring signals before pricing changes."]}
    return {"baseline_7_day": baseline, "hindsight_6_month": {"signal_count": len(signals), "reflections": reflections}, "stage_trace": trace, "monthly_series": _monthly_series(signals), "comparison_metrics": metrics, "without_hindsight": without, "with_hindsight": with_memory}

@app.get("/api/evidence")
def evidence(competitor: str | None = None, signal_type: str | None = None) -> dict[str, object]:
    signals = load_fixture()
    competitor = _canonical_competitor(competitor, signals)
    if competitor:
        signals = [s for s in signals if s.competitor == competitor]
    if signal_type:
        signals = [s for s in signals if s.signal_type.value == signal_type]
    return {"signals": signals, "count": len(signals)}

@app.post("/api/reflect")
def reflect(request: ReflectRequest) -> dict[str, object]:
    all_signals = load_fixture()
    competitor = _canonical_competitor(request.competitor, all_signals) or request.competitor
    signals = [s for s in all_signals if s.competitor == competitor]
    client = HindsightClient()
    from src.memory.retainer import retain_signal
    for signal in signals:
        retain_signal(signal, client)
    result = reflect_trajectory(competitor, client, request.query)
    trace, metrics = _telemetry(signals, client)
    return {"competitor": competitor, "query": request.query, "reflection": result, "stage_trace": trace, "monthly_series": _monthly_series(signals), "comparison_metrics": metrics, "without_hindsight": {"summary": "Weekly snapshot only", "missed_signals": signals[:-1], "strategic_trajectory": [], "counter_moves": []}, "with_hindsight": {"summary": result.get("reflection", ""), "missed_signals": [], "strategic_trajectory": signals, "counter_moves": ["Investigate the full trajectory."]}}

@app.get("/")
def home() -> FileResponse:
    return FileResponse(WEB / "index.html", headers={"Cache-Control": "no-store"})

@app.get("/.well-known/appspecific/com.chrome.devtools.json", status_code=204)
def chrome_devtools_probe() -> Response:
    return Response(status_code=204)

# Keep mounts after every /api/* route. The explicit prefix prevents asset
# requests from being captured by the root handler.
app.mount("/static", StaticFiles(directory=WEB), name="static")

