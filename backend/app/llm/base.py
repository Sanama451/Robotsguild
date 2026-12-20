from abc import ABC, abstractmethod


class LLMProviderError(Exception):
    pass


class LLMProviderNotConfiguredError(LLMProviderError):
    pass


class LLMProviderTimeoutError(LLMProviderError):
    pass


class LLMProvider(ABC):
    @abstractmethod
    async def complete(self, messages: list[dict[str, str]]) -> str: ...
