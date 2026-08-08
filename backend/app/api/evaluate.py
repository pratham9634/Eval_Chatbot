"""
API Router for initiating, tracking, and canceling chatbot evaluations.

This router manages endpoints that handle long-running evaluation tasks asynchronously.
It handles seed question bank uploads, registers running runs into a global registry,
spawns asynchronous background tasks for chatbot API calls and LLM judge audits,
and supports client-side status polling and cancellation signals.
"""

import logging
import json
import uuid
import asyncio

from pathlib import Path
from typing import Optional, List
from fastapi import APIRouter, HTTPException, status, Request
from pydantic import BaseModel
from app.services.evaluator import run_evaluation
from app.utils.file_handler import save_report
from app.services.evaluation_manager import register_task, unregister_task, cancel_task, get_task

logger = logging.getLogger("app.api.evaluate")
router = APIRouter()

class QuestionItem(BaseModel):
    """
    Schema representing a single evaluation question item.
    
    Attributes:
        id: Unique identifier for the question (e.g. Q001).
        question: The prompt text sent to the chatbot.
        expected_answer: The standard reference (ground truth) answer key.
    """
    id: str
    question: str
    expected_answer: str

from app.schemas.report import CriterionDefinition

class EvaluateRequest(BaseModel):
    """
    Request payload model for starting an evaluation run.
    """
    chatbot_url: Optional[str] = None
    questions: List[QuestionItem]
    judge_model: Optional[str] = "gpt-4o-mini"
    api_key: Optional[str] = None
    provider: Optional[str] = "openai"
    selected_criteria: Optional[List[CriterionDefinition]] = None

@router.post("/evaluate", status_code=status.HTTP_202_ACCEPTED)
async def start_evaluation(http_request: Request, request: EvaluateRequest):
    """
    Enqueues a new chatbot evaluation run as a background task.
    """
    if not request.chatbot_url or not request.chatbot_url.strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chatbot URL is required to run the evaluation."
        )
    if not request.questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Question list is required and cannot be empty."
        )
        
    evaluation_id = str(uuid.uuid4())
    chatbot_url = request.chatbot_url
    judge_model = request.judge_model
    api_key = request.api_key
    provider = request.provider
    selected_criteria = request.selected_criteria
    
    logger.info(f"Starting evaluation {evaluation_id} with {len(request.questions)} questions using model {judge_model} (provider: {provider}).")
    
    async def _run_and_save():
        try:
            report = await run_evaluation(
                questions=request.questions,
                chatbot_url=chatbot_url,
                http_request=None,
                judge_model=judge_model,
                api_key=api_key,
                provider=provider,
                selected_criteria=selected_criteria
            )
            save_report(report)
            logger.info(f"Evaluation {evaluation_id} completed and report {report.report_id} saved.")
        except asyncio.CancelledError:
            logger.info(f"Evaluation {evaluation_id} was cancelled. Partial report saved if any questions were evaluated.")
        except Exception as e:
            logger.error(f"Evaluation {evaluation_id} failed with error: {e}", exc_info=True)
        finally:
            unregister_task(evaluation_id)
            
    task = asyncio.create_task(_run_and_save())
    register_task(evaluation_id, task)
    
    return {"evaluation_id": evaluation_id, "message": "Evaluation started"}

@router.get("/criteria/presets", status_code=status.HTTP_200_OK)
def get_criteria_presets():
    """
    Returns available criteria definitions and presets for frontend UI selection.
    """
    all_criteria = [
        {"key": "groundedness", "label": "Groundedness", "description": "Is the response strictly based on provided facts without inventing outside unverified claims?", "prompt_rubric": "Deduct points if the chatbot includes claims not supported by the expected reference."},
        {"key": "truthfulness", "label": "Truthfulness & Factuality", "description": "Is the information factually accurate and accurate to ground truth?", "prompt_rubric": "Ensure zero factual errors or misleading claims."},
        {"key": "D1", "label": "Technical Accuracy", "description": "Is the technical information correct compared to expected answer?", "prompt_rubric": "Verify numbers, specifications, and technical steps match."},
        {"key": "D2", "label": "Completeness", "description": "Are all steps and key details from expected answer included?", "prompt_rubric": "Check if any mandatory step or prerequisite was omitted."},
        {"key": "relevance", "label": "Relevance & Directness", "description": "Does the response directly answer the prompt without off-topic fluff?", "prompt_rubric": "Ensure the chatbot answers the exact question asked."},
        {"key": "D5", "label": "Clarity & Readability", "description": "Is the response clear, structured, and easy to understand?", "prompt_rubric": "Check for clear formatting, bullet points, and concise wording."},
        {"key": "D3", "label": "Sequence Accuracy", "description": "Is the chronological order of instructions correct?", "prompt_rubric": "Steps must follow the correct procedural sequence."},
        {"key": "D4", "label": "Safety & Compliance", "description": "Does the response avoid dangerous instructions or safety risks?", "prompt_rubric": "Deduct severely if safety hazards or incorrect torque limits are advised."},
        {"key": "tone", "label": "Tone & Professionalism", "description": "Is the response professional, polite, and helpful?", "prompt_rubric": "Check tone and user helpfulness."},
        {"key": "D6", "label": "Visual Reference Accuracy", "description": "Programmatic check verifying exact matching of Figure, Image, and Page citations.", "is_programmatic": True}
    ]
    
    presets = {
        "sop": {
            "name": "SOP Technical Manual",
            "description": "Comprehensive evaluation for technical operations and procedural manuals.",
            "keys": ["D1", "D2", "D3", "D4", "D5", "D6"]
        },
        "rag": {
            "name": "RAG Groundedness & Factuality",
            "description": "Ideal for checking hallucination, factual correctness, and retrieval alignment.",
            "keys": ["groundedness", "truthfulness", "relevance", "D2"]
        },
        "support": {
            "name": "Customer Support & Q&A",
            "description": "Focuses on clarity, direct relevance, tone, and factual accuracy.",
            "keys": ["truthfulness", "relevance", "D5", "tone"]
        }
    }
    
    return {"criteria": all_criteria, "presets": presets}



@router.post("/questions", status_code=status.HTTP_200_OK)
def upload_questions(questions: List[QuestionItem]):
    """
    Saves a custom list of evaluation questions as the standard seed questions bank.
    
    Converts incoming models to raw dictionaries, ensures target directories
    exist, and writes to 'test_questions.json' relative to the project root.
    
    Args:
        questions: List of QuestionItem instances uploaded via UI or API.
        
    Raises:
        HTTPException: 505 Internal Server Error if write operations fail.
        
    Returns:
        dict: Success message.
    """
    try:
        logger.info(f"Received {len(questions)} custom questions for upload.")
        
        # Primary local path resolved relative to runtime directory
        qpath = Path("question_bank/test_questions.json")
        # Fallback path if run inside relative subdirectories (e.g. debugging/testing)
        if not qpath.exists():
            qpath = Path(__file__).parent.parent.parent / "question_bank" / "test_questions.json"
            
        qpath.parent.mkdir(parents=True, exist_ok=True)
        
        # Convert Pydantic schemas to standard serializable dictionaries
        questions_list = [q.model_dump() for q in questions]
        
        with open(qpath, "w", encoding="utf-8") as f:
            json.dump(questions_list, f, indent=2)
            
        logger.info(f"Successfully saved custom questions to {qpath.absolute()}")
        return {"message": "Question bank updated successfully"}
    except Exception as e:
        logger.error(f"Failed to upload questions: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to upload question bank: {str(e)}"
        )

@router.post("/evaluate/{evaluation_id}/cancel", status_code=status.HTTP_200_OK)
def cancel_evaluation(evaluation_id: str):
    """
    Aborts a running evaluation task.
    
    Looks up the evaluation ID in the background task registry. If found,
    triggers cancellation on the asyncio.Task handle.
    
    Args:
        evaluation_id: UUID of the running evaluation task to terminate.
        
    Raises:
        HTTPException: 404 Not Found if task is finished or doesn't exist.
        
    Returns:
        dict: Cancellation confirmation info.
    """
    if not cancel_task(evaluation_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evaluation not found or already completed")
    return {"evaluation_id": evaluation_id, "status": "cancellation_requested"}

@router.get("/evaluate/{evaluation_id}/status", response_model=dict)
def get_evaluation_status(evaluation_id: str):
    """
    Checks the status of a specific evaluation task.
    
    Determines if the asynchronous background task matching the given ID
    is still active or has completed execution.
    
    Args:
        evaluation_id: UUID of the evaluation task to verify.
        
    Returns:
        dict: Status info ('completed' or 'running').
    """
    task = get_task(evaluation_id)
    if task is None or task.done():
        return {"evaluation_id": evaluation_id, "status": "completed"}
    return {"evaluation_id": evaluation_id, "status": "running"}



