from src.agent.baseline import baseline_brief
from src.agent.llm import LLMClient
from src.memory.analyzer import recall_evidence, reflect_trajectory
from src.memory.client import HindsightClient
from src.schemas import CompetitorSignal

def memory_brief(competitor: str, signals: list[CompetitorSignal], memory: HindsightClient, llm: LLMClient | None = None) -> dict[str, object]:
    recent = [s for s in signals if s.competitor == competitor]
    evidence = recall_evidence(competitor, "Hiring, messaging, feature and pricing trajectory", memory, limit=50)
    reflection = reflect_trajectory(competitor, memory)
    fallback = {"executive_summary": reflection.get("reflection", "Memory-backed trajectory reviewed."), "detected_trajectory": [s.signal_type.value for s in recent], "blind_spots_vs_weekly": ["Earlier hiring and messaging signals are absent from a 7-day-only view."], "recommended_counter_moves": ["Review the hiring-to-messaging sequence before adjusting positioning."], "evidence": evidence}
    if llm is None:
        llm = LLMClient()
    return llm.chat_json([{"role": "system", "content": "Return concise JSON with executive_summary, detected_trajectory, blind_spots_vs_weekly, recommended_counter_moves."}, {"role": "user", "content": str({"signals": [s.model_dump(mode="json") for s in recent], "evidence": evidence, "reflection": reflection, "weekly_baseline": baseline_brief(recent)})}], fallback=fallback)

