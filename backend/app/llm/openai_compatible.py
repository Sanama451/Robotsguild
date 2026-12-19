import asyncio

import httpx

from app.llm.base import LLMProvider, LLMProviderError, LLMProviderTimeoutError

RATE_LIMIT_RETRIES = 2
MAX_RETRY_DELAY = 10.0


def _retry_delay(response: httpx.Response) -> float:
    try:
        delay = float(response.headers.get("retry-after", "1"))
    except ValueError:
        delay = 1.0
    return min(max(delay, 0.0), MAX_RETRY_DELAY)


class OpenAICompatibleProvider(LLMProvider):
    def __init__(
        self,
        *,
        name: str,
        base_url: str,
        api_key: str,
        model: str,
        timeout: float,
        max_tokens: int,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.name = name
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.model = model
        self.timeout = timeout
        self.max_tokens = max_tokens
        self.transport = transport

    async def complete(self, messages: list[dict[str, str]]) -> str:
        payload = {
            "model": self.model,
            "messages": messages,
            "temperature": 0.2,
            "max_tokens": self.max_tokens,
            "response_format": {"type": "json_object"},
        }
        headers = {"Authorization": f"Bearer {self.api_key}"}
        try:
            async with httpx.AsyncClient(
                timeout=self.timeout, transport=self.transport
            ) as client:
                for attempt in range(RATE_LIMIT_RETRIES + 1):
                    response = await client.post(
                        f"{self.base_url}/chat/completions",
                        headers=headers,
                        json=payload,
                    )
                    if response.status_code != 429 or attempt == RATE_LIMIT_RETRIES:
                        break
                    await asyncio.sleep(_retry_delay(response))
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
        except httpx.TimeoutException as e:
            raise LLMProviderTimeoutError(f"{self.name} request timed out") from e
        except httpx.HTTPStatusError as e:
            raise LLMProviderError(
                f"{self.name} returned HTTP {e.response.status_code}"
            ) from e
        except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError) as e:
            raise LLMProviderError(f"{self.name} request failed") from e

        if not isinstance(content, str) or not content.strip():
            raise LLMProviderError(f"{self.name} returned an empty answer")
        return content
