import logging

from fastapi import APIRouter, HTTPException

from app.api.deps import LLMProviderDep
from app.llm.base import LLMProviderError, LLMProviderTimeoutError
from app.llm.summary import summarize_meeting
from app.models import MeetingSummary, MeetingTranscript

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/meetings", tags=["meetings"])


@router.post("/summary", response_model=MeetingSummary)
async def summarize(
    transcript: MeetingTranscript, provider: LLMProviderDep
) -> MeetingSummary:
    """
    Summarize a meeting transcript and extract its tasks.
    """
    try:
        return await summarize_meeting(provider, transcript.text)
    except LLMProviderTimeoutError as e:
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
