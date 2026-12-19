from datetime import date
import pytest
from pydantic import ValidationError
from src.schemas import CompetitorSignal, SignalType
from src.ingestion.kaggle_loader import load_kaggle_signals

def test_signal_accepts_all_required_fields() -> None:
    signal = CompetitorSignal(competitor="Acme", signal_type=SignalType.hiring_signal, occurred_on=date(2026, 1, 1), summary="Hired a sales lead")
    assert signal.signal_type == SignalType.hiring_signal

def test_signal_rejects_invalid_confidence() -> None:
    with pytest.raises(ValidationError):
        CompetitorSignal(competitor="Acme", signal_type="pricing_change", occurred_on="2026-01-01", summary="Changed price", confidence=2)

def test_kaggle_loader_parses_raw_csv(tmp_path) -> None:
    path = tmp_path / "jobs.csv"
    path.write_text("company,job_title,posting_date,salary_usd\nAcme,ML Engineer,2026-07-01T12:00:00+05:30,120000\n", encoding="utf-8")
    signals = load_kaggle_signals(path, limit=1)
    assert signals[0].occurred_on.isoformat() == "2026-07-01"
    assert signals[0].signal_type == SignalType.hiring_signal

def test_kaggle_loader_reports_missing_columns(tmp_path) -> None:
    path = tmp_path / "bad.csv"
    path.write_text("company,salary_usd\nAcme,120000\n", encoding="utf-8")
    with pytest.raises(ValueError, match="missing required"):
        load_kaggle_signals(path)

