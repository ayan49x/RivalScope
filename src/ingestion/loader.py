import json
from pathlib import Path
from collections.abc import Iterator
from src.memory.client import HindsightClient
from src.memory.retainer import retain_signal
from src.schemas import CompetitorSignal

def load_fixture(path: Path | None = None) -> list[CompetitorSignal]:
    fixture = path or Path(__file__).resolve().parents[2] / "data/fixtures/six_month_competitors.json"
    events = json.loads(fixture.read_text(encoding="utf-8"))["events"]
    return sorted((CompetitorSignal.model_validate(event) for event in events), key=lambda s: s.occurred_on)

def ingest_months(path: Path | None = None, client: HindsightClient | None = None) -> Iterator[CompetitorSignal]:
    memory = client or HindsightClient()
    for signal in load_fixture(path):
        retain_signal(signal, memory)
        yield signal

