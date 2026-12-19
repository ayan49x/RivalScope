from __future__ import annotations
import json
import time
from typing import Any
import httpx
from src.config import Settings, get_settings

class LLMClient:
    def __init__(self, settings: Settings | None = None, transport: httpx.BaseTransport | None = None, retries: int = 2) -> None:
        self.settings = settings or get_settings()
        self.transport = transport
        self.retries = retries

    def chat_json(self, messages: list[dict[str, str]], *, fallback: dict[str, Any], temperature: float = 0.2) -> dict[str, Any]:
        if not self.settings.llm_api_key:
            return fallback
        payload = {"model": self.settings.llm_model, "messages": messages, "temperature": temperature, "response_format": {"type": "json_object"}}
        headers = {"Authorization": f"Bearer {self.settings.llm_api_key}"}
        for attempt in range(self.retries + 1):
            try:
                with httpx.Client(base_url=self.settings.llm_base_url, headers=headers, transport=self.transport, timeout=20) as client:
                    response = client.post("/chat/completions", json=payload)
                    response.raise_for_status()
                    content = response.json()["choices"][0]["message"]["content"]
                    parsed = json.loads(content)
                    return parsed if isinstance(parsed, dict) else fallback
            except (httpx.HTTPError, KeyError, IndexError, TypeError, json.JSONDecodeError):
                if attempt < self.retries:
                    time.sleep(0.1 * (attempt + 1))
        return fallback

