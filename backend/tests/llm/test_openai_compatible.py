import asyncio
import json
from collections.abc import Callable
from unittest.mock import patch

import httpx
import pytest

from app.llm.base import LLMProviderError, LLMProviderTimeoutError
from app.llm.factory import create_llm_provider
from app.llm.openai_compatible import OpenAICompatibleProvider

MESSAGES = [{"role": "user", "content": "hello"}]


def make_provider(
    handler: Callable[[httpx.Request], httpx.Response],
) -> OpenAICompatibleProvider:
    return OpenAICompatibleProvider(
        name="groq",
        base_url="https://llm.test/v1/",
        api_key="test-key",
        model="test-model",
        timeout=5,
        max_tokens=100,
        transport=httpx.MockTransport(handler),
    )


def reply(content: str) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


def test_complete() -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return reply('{"ok": true}')

    result = asyncio.run(make_provider(handler).complete(MESSAGES))
    assert result == '{"ok": true}'
    assert str(requests[0].url) == "https://llm.test/v1/chat/completions"
    assert requests[0].headers["authorization"] == "Bearer test-key"
    body = json.loads(requests[0].content)
    assert body["model"] == "test-model"
    assert body["messages"] == MESSAGES
    assert body["response_format"] == {"type": "json_object"}


def test_complete_retries_rate_limit() -> None:
    responses = [httpx.Response(429, headers={"retry-after": "0"}), reply("{}")]
    provider = make_provider(lambda _: responses.pop(0))
    assert asyncio.run(provider.complete(MESSAGES)) == "{}"


def test_complete_rate_limit_exhausted() -> None:
    calls: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return httpx.Response(429, headers={"retry-after": "0"})

    with pytest.raises(LLMProviderError, match="HTTP 429"):
        asyncio.run(make_provider(handler).complete(MESSAGES))
    assert len(calls) == 3


def test_complete_timeout() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("timed out", request=request)

    with pytest.raises(LLMProviderTimeoutError):
        asyncio.run(make_provider(handler).complete(MESSAGES))


def test_complete_error_hides_key() -> None:
    provider = make_provider(lambda _: httpx.Response(401, json={"error": "bad"}))
    with pytest.raises(LLMProviderError) as exc_info:
        asyncio.run(provider.complete(MESSAGES))
    assert "test-key" not in str(exc_info.value)


def test_complete_empty_answer() -> None:
    with pytest.raises(LLMProviderError, match="empty"):
        asyncio.run(make_provider(lambda _: reply("  ")).complete(MESSAGES))


def test_create_llm_provider_openai() -> None:
    with (
        patch("app.core.config.settings.LLM_PROVIDER", "openai"),
        patch("app.core.config.settings.OPENAI_API_KEY", "sk-test"),
    ):
        provider = create_llm_provider()
    assert isinstance(provider, OpenAICompatibleProvider)
    assert provider.base_url == "https://api.openai.com/v1"
    assert provider.model == "gpt-4o-mini"
