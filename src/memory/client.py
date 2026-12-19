from __future__ import annotations
from typing import Any
import httpx
from src.config import Settings, get_settings

try:
    from hindsight_client import Hindsight as _SdkHindsight
except ImportError:
    _SdkHindsight = None

class HindsightError(RuntimeError):
    """Raised when Hindsight cannot complete a memory operation."""

def normalize_recall(payload: Any) -> dict[str, Any]:
    """Return a stable ``{'memories': list}`` shape for SDK and REST responses."""
    if isinstance(payload, list):
        return {"memories": payload}
    if not isinstance(payload, dict):
        return {"memories": []}
    for key in ("memories", "results", "items"):
        value = payload.get(key)
        if isinstance(value, list):
            return {**payload, "memories": value}
    data = payload.get("data")
    if isinstance(data, list):
        return {**payload, "memories": data}
    if isinstance(data, dict):
        return normalize_recall(data) | {k: v for k, v in payload.items() if k != "data"}
    return {**payload, "memories": []}

class HindsightClient:
    def __init__(self, settings: Settings | None = None, transport: httpx.BaseTransport | None = None) -> None:
        self.settings = settings or get_settings()
        self._transport = transport
        self._local: dict[str, list[dict[str, Any]]] = {}
        self._sdk = None if self.settings.hindsight_dry_run or _SdkHindsight is None else _SdkHindsight(base_url=self.settings.hindsight_base_url, api_key=self.settings.hindsight_api_key)

    def _request(self, method: str, path: str, payload: dict[str, Any]) -> Any:
        headers = {"Authorization": f"Bearer {self.settings.hindsight_api_key}"} if self.settings.hindsight_api_key else {}
        try:
            with httpx.Client(base_url=self.settings.hindsight_base_url, headers=headers, transport=self._transport, timeout=20) as client:
                url = f"{self.settings.hindsight_base_url}{path}"
                response = client.request(method, url, json=payload)
                response.raise_for_status()
                return response.json()
        except httpx.HTTPStatusError as exc:
            raise HindsightError(f"Hindsight {method} {url} returned {exc.response.status_code}: {exc.response.text}") from exc
        except (httpx.HTTPError, ValueError) as exc:
            raise HindsightError(f"Hindsight {method} {url} failed: {exc}") from exc

    def retain(self, bank_id: str, content: str, *, timestamp: str, tags: list[str]) -> dict[str, Any]:
        payload = {"items": [{"content": content, "timestamp": timestamp, "tags": tags}]}
        if self.settings.hindsight_dry_run:
            self._local.setdefault(bank_id, []).append({**payload, "bank_id": bank_id})
            return {"ok": True, "dry_run": True, "bank_id": bank_id}
        if self._sdk is not None:
            return self._sdk.retain(bank_id=bank_id, content=content, timestamp=timestamp, tags=tags)
        return self._request("POST", f"/v1/default/banks/{bank_id}/memories", payload)

    def recall(self, bank_id: str, query: str, *, limit: int = 10) -> dict[str, Any]:
        if self.settings.hindsight_dry_run:
            memories = self._local.get(bank_id, [])
            return {"memories": memories[-limit:], "dry_run": True}
        if self._sdk is not None:
            return normalize_recall(self._sdk.recall(bank_id=bank_id, query=query, limit=limit))
        return normalize_recall(self._request("POST", f"/v1/default/banks/{bank_id}/memories/recall", {"query": query, "limit": limit}))

    def reflect(self, bank_id: str, query: str) -> dict[str, Any]:
        if self.settings.hindsight_dry_run:
            memories = self._local.get(bank_id, [])
            return {"reflection": f"{len(memories)} retained signals for {bank_id}; trajectory is available from the recalled evidence.", "dry_run": True}
        if self._sdk is not None:
            return self._sdk.reflect(bank_id=bank_id, query=query)
        return self._request("POST", f"/v1/default/banks/{bank_id}/reflect", {"query": query})

