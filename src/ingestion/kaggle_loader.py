from __future__ import annotations
import csv
from datetime import datetime, timezone
from pathlib import Path
from src.schemas import CompetitorSignal, SignalType

def _column(headers: list[str], names: tuple[str, ...]) -> str | None:
    normalized = {h.strip().lower().replace(" ", "_"): h for h in headers}
    for name in names:
        if name in normalized:
            return normalized[name]
    return None

def _utc_date(value: str, column: str) -> str:
    raw = value.strip()
    if not raw:
        raise ValueError(f"empty {column} value")
    parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).date().isoformat()

def load_kaggle_signals(csv_path: Path, limit: int = 100) -> list[CompetitorSignal]:
    if limit < 1:
        raise ValueError("limit must be at least 1")
    with csv_path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        headers = reader.fieldnames or []
        role = _column(headers, ("job_title", "role", "title", "position"))
        date = _column(headers, ("posting_date", "date", "occurred_on", "published_at"))
        company = _column(headers, ("company", "company_name", "employer", "organization"))
        salary = _column(headers, ("salary_usd", "salary", "annual_salary", "compensation"))
        funding = _column(headers, ("funding", "funding_round", "funding_amount", "investment"))
        industry = _column(headers, ("industry", "sector"))
        missing = [label for label, value in (("role", role), ("date", date)) if value is None]
        if missing:
            raise ValueError(f"Kaggle CSV missing required column(s): {', '.join(missing)}")
        signals: list[CompetitorSignal] = []
        for row in reader:
            if len(signals) >= limit:
                break
            title = (row.get(role) or "").strip()
            if not title:
                continue
            company_name = (row.get(company) or row.get(industry) or "Kaggle market") .strip()
            signal_type = SignalType.messaging_shift if funding and (row.get(funding) or "").strip() else SignalType.hiring_signal
            details = [f"Role: {title}"]
            if salary and row.get(salary): details.append(f"Salary: {row[salary].strip()}")
            signals.append(CompetitorSignal(competitor=company_name, signal_type=signal_type, occurred_on=_utc_date(row.get(date, ""), date), summary="; ".join(details), source=f"kaggle:{csv_path.name}"))
        return signals

