"""
Client handler for interacting with the target Standard Operating Procedure (SOP) chatbot.

This module sends prompts to the target chatbot service endpoint over HTTP POST. It supports:
- Keyword-based mock fallbacks when the chatbot is offline or endpoint URL is missing.
- Asynchronous stream parsing of Server-Sent Events (SSE) data containing text segments.
- Standard JSON/text responses fallback if streaming is disabled or not supported.
"""

import os
import logging
import json
import httpx
from dotenv import load_dotenv

# Load env variables from a local .env configuration file
load_dotenv()
logger = logging.getLogger("app.chatbot_client")

# Predefined high-fidelity mock responses mapped to common question categories.
# Used for local testing and as fallbacks if the remote chatbot endpoint is unreachable.
MOCK_RESPONSES = {
    "Q001": "Remove the brush, hopper shell, bracket, roller wheel, and bushing before removing the brush cover. Remove the seven hex socket countersunk head screws, remove the brush deck, then push right and remove from the left.",
    "Q002": "Torque the main driveshaft bolts to exactly 25 Nm. Ensure you tighten them in a star pattern to distribute tension evenly. Apply a drop of blue threadlocker to each bolt before fastening.",
    "Q003": "To calibrate the optical alignment sensor: first turn off the power, then wipe the sensor lens clean using a microfiber cloth and isopropyl alcohol. Place the standard calibration card exactly 10cm from the lens. Turn the power back on and press the 'Calibrate' button for 3 seconds until the LED turns green.",
    "Q004": "Before you replace the heating element, ensure the power cord is disconnected. Verify the system is fully cooled down (below 30C), and make sure the water tank is completely drained to avoid water damage or burns.",
    "Q005": "Inspect the vacuum seal gasket for cracks, permanent deformation, or loss of elasticity. To perform a leak test, pressurize the system, apply soapy water to the gasket surface, and look for bubble formations indicating air escape."
}

# General fallback reply if no keyword match is triggered in evaluation
DEFAULT_MOCK = "SOP Chatbot: Locate the module on the primary assembly chassis. Power off all electrical supplies. Loosen the retaining screws, detach the connection cables, and carefully remove the module. Clean the mounting area before installing the replacement."

from typing import Optional

async def get_chatbot_response(question: str, chatbot_url: Optional[str] = None) -> str:
    """
    Queries the chatbot endpoint with a prompt and returns the text response.
    
    If the endpoint URL is missing, or if the request fails due to timeouts/network issues,
    this function performs keyword matching on the prompt text and returns a realistic
    mock answer from MOCK_RESPONSES.
    
    If chatbot_url is configured, executes a POST stream, reading lines to detect
    SSE ('data: ') json frames, extracting 'text' segments from events of type 'final'.
    
    Args:
        question: The prompt text string to evaluate.
        chatbot_url: The target endpoint URL.
        
    Returns:
        str: The chatbot's reply text.
    """
    logger.info(f"here is chatbot url we insert at ui: {chatbot_url}")
    url = chatbot_url or None
    
    # Keyword matcher matching relevant test questions to high-fidelity mocks
    matched_mock = DEFAULT_MOCK
    for q_id, ans in MOCK_RESPONSES.items():
        if q_id.lower() in question.lower() or "brush cover" in question.lower() and q_id == "Q001":
            matched_mock = ans
            break
        elif "torque" in question.lower() and q_id == "Q002":
            matched_mock = ans
            break
        elif "calibrate" in question.lower() and q_id == "Q003":
            matched_mock = ans
            break
        elif "heating element" in question.lower() and q_id == "Q004":
            matched_mock = ans
            break
        elif "gasket" in question.lower() and q_id == "Q005":
            matched_mock = ans
            break

    # If endpoint url is missing, use mock mode directly
    if not url:
        logger.warning("SOP_CHATBOT_URL is not set. Mock mode active. Using realistic mock response.")
        return f"Chatbot unavailable — mock response used\n\n{matched_mock}"

    try:
        headers = {
            "Content-Type": "application/json"
        }
        
        # Open an async HTTP stream with a 30-second connection timeout
        async with httpx.AsyncClient(timeout=30.0) as client:
            async with client.stream("POST", url, json={"query": question}, headers=headers) as response:
                response.raise_for_status()
                
                full_text = []
                is_sse = False
                
                # Iterate line by line over the network stream
                async for line in response.aiter_lines():
                    # Check if standard Server-Sent Events (SSE) format is received
                    if line.startswith("data:"):
                        is_sse = True
                        data_str = line[5:].strip()
                        if not data_str:
                            continue
                        try:
                            event_data = json.loads(data_str)
                            # Target specific segment packages where event type is 'final'
                            if event_data.get("type") == "final":
                                segments = event_data.get("segments", [])
                                for seg in segments:
                                    text = seg.get("text", "")
                                    if text:
                                        full_text.append(text)
                        except json.JSONDecodeError:
                            logger.warning(f"Failed to parse SSE data line as JSON: {line}")
                
                if is_sse:
                    if full_text:
                        return "\n\n".join(full_text)
                    else:
                        logger.warning("SSE response received but no text was extracted from final segments.")
                        return "Error: No response text received from the chatbot stream."
                
                # Fallback handler: parse as a standard HTTP JSON/text payload if not formatted as SSE
                await response.aread()
                try:
                    data = response.json()
                    if isinstance(data, dict):
                        return data.get("response", data.get("text", str(data)))
                    return str(data)
                except Exception:
                    return response.text

    except Exception as e:
        logger.error(f"Chatbot client error: {e}. Falling back to mock response.")
        return f"Chatbot unavailable — mock response used\n\n{matched_mock}"


