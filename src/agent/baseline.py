from datetime import timedelta
from src.schemas import CompetitorSignal

def baseline_brief(signals: list[CompetitorSignal], *, as_of=None) -> dict[str, object]:
    if not signals:
        return {"executive_summary": "No recent signals detected.", "detected_trajectory": [], "signal_count": 0}
    end = as_of or max(s.occurred_on for s in signals)
    recent = [s for s in signals if end - timedelta(days=7) <= s.occurred_on <= end]
    types = [s.signal_type.value for s in recent]
    return {"executive_summary": f"The 7-day baseline found {len(recent)} recent signals.", "detected_trajectory": types, "signal_count": len(recent), "signals": recent}

