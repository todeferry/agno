"""
App Settings
============

Shared runtime objects for the platform.
"""

from agno.models.openai import OpenAIResponses


def default_model() -> OpenAIResponses:
    """Fresh model instance per agent — avoids shared-state footguns."""
    # The relay cannot read a prior response stored under another upstream
    # account, so continue by replaying context instead of previous_response_id.
    return OpenAIResponses(id="gpt-6.1-sol", use_previous_response_id=False)


def manager_model() -> OpenAIResponses:
    """Model for OS Manager and Company Product Manager."""
    return OpenAIResponses(id="gpt-6.1-sol", use_previous_response_id=False)
