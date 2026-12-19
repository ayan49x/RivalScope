from datetime import date
from enum import Enum
from pydantic import BaseModel, Field

class SignalType(str, Enum):
    pricing_change = "pricing_change"
    feature_launch = "feature_launch"
    messaging_shift = "messaging_shift"
    hiring_signal = "hiring_signal"

class CompetitorSignal(BaseModel):
    competitor: str = Field(min_length=1)
    signal_type: SignalType
    occurred_on: date
    summary: str = Field(min_length=1)
    source: str = "fixture"
    confidence: float = Field(default=0.8, ge=0, le=1)

class CompareRequest(BaseModel):
    competitors: list[str] = Field(default_factory=list)
    since: date | None = None
    signal_types: list[SignalType] = Field(default_factory=list)

class CompareResponse(BaseModel):
    signals: list[CompetitorSignal]
    summary: str

class ReflectResponse(BaseModel):
    bank: str
    reflection: str
    signal_count: int = Field(ge=0)

