import asyncio
import logging
import time
from collections import defaultdict, deque

from fastapi import APIRouter, Depends, HTTPException, Request

from app.core.config import settings
from app.llm.base import (
    LLMProviderError,
    LLMProviderNotConfiguredError,
    LLMProviderTimeoutError,
)
from app.llm.factory import create_llm_provider
from app.llm.summary import summarize_meeting
from app.models import MeetingSummary, MeetingTranscript

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/meetings", tags=["meetings"])

llm_slots = asyncio.Semaphore(5)
recent_requests: defaultdict[str, deque[float]] = defaultdict(deque)


def limit_requests(request: Request) -> None:
    now = time.monotonic()
    for ip in [ip for ip, hits in recent_requests.items() if now - hits[-1] > 60]:
        del recent_requests[ip]
    hits = recent_requests[request.client.host if request.client else "unknown"]
    while hits and now - hits[0] > 60:
        hits.popleft()
    if len(hits) >= settings.MEETINGS_RATE_LIMIT_PER_MINUTE:
        raise HTTPException(
            status_code=429, detail="Too many requests, please try again in a minute"
        )
    hits.append(now)


@router.post(
    "/summary",
    response_model=MeetingSummary,
    dependencies=[Depends(limit_requests)],
)
async def summarize(transcript: MeetingTranscript) -> MeetingSummary:
    """
    Summarize a meeting transcript and extract its tasks.
    """
    try:
        provider = create_llm_provider()
        async with asyncio.timeout(settings.LLM_TOTAL_TIMEOUT_SECONDS):
            async with llm_slots:
                return await summarize_meeting(provider, transcript.text)
    except LLMProviderNotConfiguredError:
        raise HTTPException(
            status_code=503, detail="The summary service is not configured yet"
        )
    except (LLMProviderTimeoutError, TimeoutError) as e:
        logger.warning("Meeting summary failed: %s", e)
        raise HTTPException(
            status_code=503,
            detail="The summary service took too long to respond, please try again",
        )
    except LLMProviderError as e:
        logger.warning("Meeting summary failed: %s", e)
        raise HTTPException(
            status_code=502,
            detail="Could not get a summary from the language model, please try again",
        )
