import asyncio
import json
from collections.abc import Generator
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from app.api.routes.meetings import recent_requests
from app.core.config import settings
from app.llm.base import LLMProvider, LLMProviderError, LLMProviderTimeoutError

URL = f"{settings.API_V1_STR}/meetings/summary"


class FakeProvider(LLMProvider):
    def __init__(self) -> None:
        self.replies: list[str] = []
        self.error: Exception | None = None
        self.calls: list[list[dict[str, str]]] = []

    async def complete(self, messages: list[dict[str, str]]) -> str:
        self.calls.append(messages)
        if self.error:
            raise self.error
        return self.replies.pop(0)


@pytest.fixture(autouse=True)
def reset_rate_limit() -> None:
    recent_requests.clear()


@pytest.fixture
def provider() -> Generator[FakeProvider]:
    fake = FakeProvider()
    with patch("app.api.routes.meetings.create_llm_provider", return_value=fake):
        yield fake


def test_summarize_meeting(client: TestClient, provider: FakeProvider) -> None:
    provider.replies = [
        json.dumps(
            {
                "summary": "Discussed the release.",
                "has_tasks": True,
                "tasks": [
                    {"title": "Fix login bug", "assignee": "Anya", "due": "Thursday"},
                    {"title": "Update docs", "assignee": None, "due": None},
                ],
            }
        )
    ]
    response = client.post(URL, json={"text": "  Anya fixes the login bug  "})
    assert response.status_code == 200
    content = response.json()
    assert content["summary"] == "Discussed the release."
    assert content["has_tasks"] is True
    assert content["tasks"][0] == {
        "title": "Fix login bug",
        "assignee": "Anya",
        "due": "Thursday",
    }
    assert content["tasks"][1]["assignee"] is None
    assert content["tasks"][1]["due"] is None
    assert provider.calls[0][-1]["content"] == "Anya fixes the login bug"


def test_summarize_meeting_without_tasks(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.replies = [
        json.dumps({"summary": "Just a sync.", "has_tasks": True, "tasks": []})
    ]
    response = client.post(URL, json={"text": "We talked about the weather"})
    assert response.status_code == 200
    content = response.json()
    assert content["has_tasks"] is False
    assert content["tasks"] == []


def test_summarize_meeting_empty_text(
    client: TestClient, provider: FakeProvider
) -> None:
    for text in ["", "   \n\t "]:
        response = client.post(URL, json={"text": text})
        assert response.status_code == 422
    assert provider.calls == []


def test_summarize_meeting_text_too_long(
    client: TestClient, provider: FakeProvider
) -> None:
    response = client.post(URL, json={"text": "a" * 20_001})
    assert response.status_code == 422
    assert provider.calls == []


def test_summarize_meeting_length_checked_after_strip(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.replies = [json.dumps({"summary": "Ok.", "has_tasks": False, "tasks": []})]
    response = client.post(URL, json={"text": "a" * 20_000 + "\n  "})
    assert response.status_code == 200


def test_summarize_meeting_invalid_output_retried(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.replies = [
        "not json",
        json.dumps({"summary": "Ok.", "has_tasks": False, "tasks": []}),
    ]
    response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 200
    assert response.json()["summary"] == "Ok."
    assert len(provider.calls) == 2


def test_summarize_meeting_invalid_output(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.replies = ["not json", json.dumps({"summary": "No tasks key"})]
    response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 502
    assert "try again" in response.json()["detail"]
    assert len(provider.calls) == 2


def test_summarize_meeting_provider_error(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.error = LLMProviderError("groq returned HTTP 500")
    response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 502
    assert "groq" not in response.json()["detail"]


def test_summarize_meeting_provider_timeout(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.error = LLMProviderTimeoutError("groq request timed out")
    response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 503
    assert "too long" in response.json()["detail"]


def test_summarize_meeting_rate_limited(
    client: TestClient, provider: FakeProvider
) -> None:
    provider.replies = [
        json.dumps({"summary": "Ok.", "has_tasks": False, "tasks": []})
    ] * 2
    with patch("app.core.config.settings.MEETINGS_RATE_LIMIT_PER_MINUTE", 2):
        statuses = [
            client.post(URL, json={"text": "Meeting"}).status_code for _ in range(3)
        ]
    assert statuses == [200, 200, 429]
    assert len(provider.calls) == 2


def test_summarize_meeting_total_timeout(client: TestClient) -> None:
    class SlowProvider(LLMProvider):
        async def complete(self, messages: list[dict[str, str]]) -> str:
            await asyncio.sleep(5)
            return "{}"

    with (
        patch("app.api.routes.meetings.create_llm_provider", SlowProvider),
        patch("app.core.config.settings.LLM_TOTAL_TIMEOUT_SECONDS", 0.05),
    ):
        response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 503
    assert "too long" in response.json()["detail"]


def test_summarize_meeting_without_api_key(client: TestClient) -> None:
    with (
        patch("app.core.config.settings.LLM_PROVIDER", "groq"),
        patch("app.core.config.settings.GROQ_API_KEY", None),
    ):
        response = client.post(URL, json={"text": "Short meeting"})
    assert response.status_code == 503
    assert response.json()["detail"] == "The summary service is not configured yet"


def test_summarize_meeting_invalid_text_without_api_key(client: TestClient) -> None:
    with (
        patch("app.core.config.settings.LLM_PROVIDER", "groq"),
        patch("app.core.config.settings.GROQ_API_KEY", None),
    ):
        response = client.post(URL, json={"text": "   "})
    assert response.status_code == 422
