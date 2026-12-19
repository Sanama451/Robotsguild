from app.core.config import settings
from app.llm.base import LLMProvider, LLMProviderNotConfiguredError
from app.llm.openai_compatible import OpenAICompatibleProvider

BASE_URLS = {
    "groq": "https://api.groq.com/openai/v1",
    "openai": "https://api.openai.com/v1",
}


def create_llm_provider() -> LLMProvider:
    name = settings.LLM_PROVIDER
    if name == "openai":
        api_key, model = settings.OPENAI_API_KEY, settings.LLM_OPENAI_MODEL
    else:
        api_key, model = settings.GROQ_API_KEY, settings.LLM_GROQ_MODEL
    if not api_key:
        raise LLMProviderNotConfiguredError(f"API key for {name} is not set")

    return OpenAICompatibleProvider(
        name=name,
        base_url=BASE_URLS[name],
        api_key=api_key,
        model=model,
        timeout=settings.LLM_TIMEOUT_SECONDS,
        max_tokens=settings.LLM_MAX_TOKENS,
    )
