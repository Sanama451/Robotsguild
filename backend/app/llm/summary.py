from pydantic import ValidationError

from app.llm.base import LLMProvider, LLMProviderError
from app.models import MeetingSummary

SYSTEM_PROMPT = """\
You turn meeting transcripts into a short summary and a list of tasks.

Reply with a JSON object only, in this shape:
{"summary": string, "has_tasks": boolean, "tasks": [{"title": string, "assignee": string or null, "due": string or null}]}

Rules:
- Write the summary and task titles in the language of the transcript.
- The summary is 2-5 sentences: what was discussed and what was decided.
- A task is an action someone agreed or was asked to do. Ideas, opinions and \
general wishes are not tasks.
- "assignee" is the person who takes the task on themselves (the speaker of \
"I'll do the form") or who is asked for it by name. If nobody is named, it is \
null. Never pick a person who neither took nor was given the task.
- "due" is a deadline stated for that task, written as said in the meeting \
(for example "by Wednesday"), otherwise null. Never work out a deadline \
yourself or turn a weekday into a calendar date.
- A date of an event (a release, a demo, a meeting) is not a due date for the \
tasks around it. "The release is on Friday" does not make Friday the deadline \
of any task.
- If no tasks were discussed, set "has_tasks" to false and "tasks" to [].
"""


async def summarize_meeting(provider: LLMProvider, text: str) -> MeetingSummary:
    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": text},
    ]
    # the model sometimes breaks the JSON shape, one more try usually fixes it
    for _ in range(2):
        content = await provider.complete(messages)
        try:
            result = MeetingSummary.model_validate_json(content)
        except ValidationError:
            continue
        result.has_tasks = bool(result.tasks)
        return result
    raise LLMProviderError("model returned invalid JSON")
