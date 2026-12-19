from src.memory.client import HindsightClient, normalize_recall
from src.memory.retainer import bank_id_for

def recall_evidence(competitor: str, query: str, client: HindsightClient, limit: int = 10) -> dict:
    return normalize_recall(client.recall(bank_id_for(competitor, client.settings.hindsight_bank_prefix), query, limit=limit))

def reflect_trajectory(competitor: str, client: HindsightClient, query: str = "Summarize the six-month trajectory and leading indicators.") -> dict:
    return client.reflect(bank_id_for(competitor, client.settings.hindsight_bank_prefix), query)

