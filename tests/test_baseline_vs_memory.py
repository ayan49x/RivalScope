from datetime import date
from src.agent.baseline import baseline_brief
from src.memory.client import HindsightClient
from src.config import Settings
from src.memory.retainer import retain_signal
from src.schemas import CompetitorSignal, SignalType

def test_memory_retains_earlier_signals_dropped_by_weekly_baseline() -> None:
    signals = [CompetitorSignal(competitor="Acme", signal_type=SignalType.hiring_signal, occurred_on=date(2026, 6, 1), summary="Hired enterprise sellers"), CompetitorSignal(competitor="Acme", signal_type=SignalType.messaging_shift, occurred_on=date(2026, 6, 15), summary="Shifted enterprise messaging"), CompetitorSignal(competitor="Acme", signal_type=SignalType.pricing_change, occurred_on=date(2026, 6, 30), summary="Raised enterprise pricing")]
    memory = HindsightClient(Settings(hindsight_dry_run=True))
    for signal in signals: retain_signal(signal, memory)
    weekly = baseline_brief(signals, as_of=date(2026, 6, 30))
    recalled = memory.recall("competitive-intelligence-acme", "trajectory", limit=10)["memories"]
    assert weekly["signal_count"] == 1
    assert len(recalled) == 3
    assert {item["items"][0]["tags"][0] for item in recalled} == {"hiring_signal", "messaging_shift", "pricing_change"}

