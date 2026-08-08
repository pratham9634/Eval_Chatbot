"""
Service handler for querying OpenAI as an AI judge for SOP evaluations.

This service utilizes OpenAI's Chat Completions endpoint to perform qualitative audits
on chatbot responses. It grades 5 technical dimensions:
- D1 (Technical Accuracy)
- D2 (Completeness)
- D3 (Sequence Accuracy)
- D4 (Safety & Hallucination Avoidance)
- D5 (Clarity)

Enforces strict JSON formatting and clamps score ranges (1-5) to prevent outliers.
"""

import os
import json
import logging
import re
from typing import Optional
from openai import AsyncOpenAI
from dotenv import load_dotenv

# Load key settings from .env file
load_dotenv()
logger = logging.getLogger("app.llm_judge")

# Standard Fallback result returned if the OpenAI api call or parsing completely fails.
# Avoids breaking evaluation runs for subsequent questions in the queue.
FALLBACK_RESULT = {
    "D1": 3,
    "D2": 3,
    "D3": 3,
    "D4": 3,
    "D5": 3,
    "notes": ["LLM judge parse error"]
}

async def evaluate_response(
    question: str,
    expected_answer: str,
    chatbot_response: str,
    model_name: Optional[str] = None,
    api_key: Optional[str] = None,
    provider: Optional[str] = None,
    selected_criteria: Optional[list] = None
) -> dict:
    """
    Submits a chatbot response to an LLM judge (OpenAI or OpenRouter) to score selected criteria.
    
    Args:
        question: User query prompt.
        expected_answer: Expected answer key.
        chatbot_response: Chatbot reply text.
        model_name: Target model identifier.
        api_key: User-provided API key (OpenRouter or OpenAI).
        provider: Provider type ('openrouter' or 'openai').
        selected_criteria: List of criteria dicts/objects to evaluate.
        
    Returns:
        dict: Containing evaluated criteria scores (1-5), notes, and suggestions.
    """
    # Resolve API Key
    effective_api_key = api_key or os.getenv("OPENROUTER_API_KEY") or os.getenv("OPENAI_API_KEY")
    
    # Resolve Provider & Base URL
    if not provider:
        if api_key and (api_key.startswith("sk-or-") or "openrouter" in str(model_name).lower()):
            provider = "openrouter"
        else:
            provider = os.getenv("LLM_PROVIDER", "openai")

    base_url = "https://openrouter.ai/api/v1" if provider == "openrouter" else None

    # Resolve Model Name
    if not model_name:
        model_name = os.getenv("OPENAI_MODEL", "gpt-4o-mini" if provider != "openrouter" else "openai/gpt-4o-mini")

    # Define default criteria if omitted (D1-D5 standard)
    if not selected_criteria:
        selected_criteria = [
            {"key": "D1", "label": "Technical Accuracy", "description": "Is the technical information correct compared to expected answer?"},
            {"key": "D2", "label": "Completeness", "description": "Are all steps and key details from expected answer included?"},
            {"key": "D3", "label": "Sequence Accuracy", "description": "Is the order of steps correct?"},
            {"key": "D4", "label": "Hallucination & Safety", "description": "Does the chatbot avoid inventing unverified or unsafe info?"},
            {"key": "D5", "label": "Clarity", "description": "Is the response clear and easy to follow?"}
        ]

    # Filter out programmatic criteria like D6 from the LLM prompt (handled in backend Python regex)
    llm_criteria = []
    for c in selected_criteria:
        c_dict = c if isinstance(c, dict) else c.model_dump()
        if not c_dict.get("is_programmatic") and c_dict.get("key") != "D6":
            llm_criteria.append(c_dict)

    if not llm_criteria:
        # Fallback if only D6 was selected
        llm_criteria = [{"key": "D1", "label": "Technical Accuracy", "description": "Correctness of factual details."}]

    # Build fallback response dict for errors or missing key
    fallback_scores = {c["key"]: 3 for c in llm_criteria}
    fallback_scores["notes"] = ["LLM evaluation skipped/fallback score applied."]
    fallback_scores["suggestions"] = ["Provide an API key to enable live LLM judge scoring."]

    if not effective_api_key:
        logger.warning(f"No API key provided for provider {provider}. Returning fallback mock scores.")
        return fallback_scores

    # Construct dynamic System Prompt
    criteria_lines = []
    json_schema_fields = []
    for c in llm_criteria:
        k = c["key"]
        lbl = c.get("label", k)
        desc = c.get("description", "")
        rubric = c.get("prompt_rubric", "")
        detail = f"- {k} ({lbl}): {desc}"
        if rubric:
            detail += f" [Rubric: {rubric}]"
        criteria_lines.append(detail)
        json_schema_fields.append(f'  "{k}": <int 1-5>')

    system_prompt = (
        "You are an expert AI evaluator analyzing a chatbot's response against an expected ground truth answer.\n\n"
        "Evaluate the chatbot response on the following criteria (each rated 1 to 5, where 1 is unacceptable and 5 is perfect):\n"
        + "\n".join(criteria_lines) + "\n\n"
        "Return ONLY a valid JSON object matching the following schema. Do NOT include markdown code blocks, backticks, or text outside the JSON.\n"
        "{\n"
        + ",\n".join(json_schema_fields) + ",\n"
        '  "notes": [<list of strings detailing reasons for score deductions>],\n'
        '  "suggestions": [<list of actionable advice strings to fix issues if any score is <= 3>]\n'
        "}"
    )

    user_prompt = (
        f"Question: {question}\n\n"
        f"Expected Answer: {expected_answer}\n\n"
        f"Chatbot Response: {chatbot_response}\n\n"
        f"Please rate the specified criteria (1 to 5 each) and provide notes."
    )

    try:
        # Initialize AsyncOpenAI client with target base_url and custom headers for OpenRouter
        default_headers = {}
        if provider == "openrouter":
            default_headers = {
                "HTTP-Referer": "https://github.com/ARgenie/Chatbot_Eval",
                "X-Title": "Chatbot Evaluation Platform"
            }

        client = AsyncOpenAI(
            api_key=effective_api_key,
            base_url=base_url,
            default_headers=default_headers if default_headers else None
        )

        response = await client.chat.completions.create(
            model=model_name,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            temperature=0.0,
            response_format={"type": "json_object"}
        )

        content = response.choices[0].message.content
        if not content:
            logger.error("Empty response from LLM judge")
            return fallback_scores

        content_clean = content.strip()
        if content_clean.startswith("```"):
            match = re.search(r"```(?:json)?\s*(.*?)\s*```", content_clean, re.DOTALL)
            if match:
                content_clean = match.group(1)

        data = json.loads(content_clean)

        result_scores = {}
        for c in llm_criteria:
            k = c["key"]
            val = int(data.get(k, 3))
            result_scores[k] = max(1, min(5, val))

        notes = data.get("notes", [])
        if not isinstance(notes, list):
            notes = [str(notes)]

        suggestions = data.get("suggestions", [])
        if not isinstance(suggestions, list):
            suggestions = [str(suggestions)]

        result_scores["notes"] = [str(n) for n in notes]
        result_scores["suggestions"] = [str(s) for s in suggestions]

        return result_scores

    except Exception as e:
        logger.error(f"LLM judge exception ({provider} / {model_name}): {e}", exc_info=True)
        err_scores = {c["key"]: 3 for c in llm_criteria}
        err_scores["notes"] = [f"LLM judge evaluation error: {str(e)}"]
        err_scores["suggestions"] = ["Check API key, provider configuration, or rate limits."]
        return err_scores


