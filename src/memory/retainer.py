from src.memory.client import HindsightClient
from src.schemas import CompetitorSignal

def bank_id_for(competitor: str, prefix: str) -> str:
    slug = "-".join(competitor.lower().strip().split())
    return f"{prefix}-{slug}"

def retain_signal(signal: CompetitorSignal, client: HindsightClient) -> dict:
    bank_id = bank_id_for(signal.competitor, client.settings.hindsight_bank_prefix)
    return client.retain(bank_id, signal.summary, timestamp=signal.occurred_on.isoformat(), tags=[signal.signal_type.value])

