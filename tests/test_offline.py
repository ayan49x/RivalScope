import json
from pathlib import Path
from src.schemas import CompetitorSignal

def test_fixture_has_three_competitors_and_24_events() -> None:
    payload = json.loads((Path(__file__).parents[1] / "data/fixtures/six_month_competitors.json").read_text(encoding="utf-8"))
    signals = [CompetitorSignal.model_validate(x) for x in payload["events"]]
    assert len(signals) >= 24
    assert len({x.competitor for x in signals}) == 3

