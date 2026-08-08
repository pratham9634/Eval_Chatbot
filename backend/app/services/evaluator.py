
"""
Core orchestrator for running evaluations against chatbot endpoints.

This module contains:
- The programmatic image, figure, and page citation matching algorithm (Dimension D6).
- The evaluation loop that polls the chatbot, measures response latencies,
  queries the LLM judge, aggregates dimension scores, checks for client disconnection,
  and compiles/saves final or partial evaluation reports.
"""

import os
import json
import logging
import asyncio
import time
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional, List, Any, Tuple
from fastapi import Request
from app.schemas.report import Report, QuestionResult, DimensionScores
from app.services import chatbot_client, llm_judge, report_generator
from app.utils.file_handler import save_report

logger = logging.getLogger("app.evaluator")

def calculate_image_accuracy(expected: str, chatbot_resp: str) -> Tuple[int, str, Optional[str]]:
    """
    Extracts figure references, image filenames, and page citations
    from expected answers and chatbot responses, comparing them programmatically (Dimension D6).
    
    This function leverages custom regexes to verify document citation metadata accuracy:
    - Figures: Matches variations like 'Fig. 1', 'Figure [2]', 'fig. 3-4'.
    - Image Filenames: Matches files ending in image extensions (.png, .jpg, .jpeg, etc.) in URLs or text.
    - Pages: Matches citations like 'Page 12', 'P. 22', 'pg. [3]'.
    
    Rating Criteria (D6):
    - If expected references are identical to chatbot response references: Returns Score 5.
    - If there is a mismatch on any reference type: Returns Score 1 with mismatch details.
    
    Args:
        expected: Ground-truth reference text.
        chatbot_resp: The chatbot's reply text.
        
    Returns:
        Tuple[int, str, Optional[str]]:
            - int: Image Accuracy score (1 or 5).
            - str: Observational notes summarizing the match or mismatches found.
            - Optional[str]: Guidance tips to correct document reference mismatch errors.
    """
    # Regex helper to find figure references (e.g. 'Fig. [1]', 'Figure 3')
    # Matches the word prefix and extracts digit groupings representing figure indices.
    def extract_figures(text: str) -> set:
        if not text:
            return set()
        figs = set()
        fig_pattern = re.compile(r'\bfig(?:ure)?\.?\s*\[?([\d\s~,-]+)\]?', re.IGNORECASE)
        for match in fig_pattern.finditer(text):
            nums = re.findall(r'\d+', match.group(1))
            for num in nums:
                figs.add(f"fig_{int(num)}")
        return figs

    # Regex helper to match file names ending in image extensions (.png, .jpg, etc.) in URLs or text.
    def extract_filenames(text: str) -> set:
        if not text:
            return set()
        filenames = set()
        filename_pattern = re.compile(r'\b(?:https?://\S+/)?([\w-]+\.(?:png|jpe?g|gif|webp|svg))\b', re.IGNORECASE)
        for match in filename_pattern.finditer(text):
            filenames.add(match.group(1).lower())
        return filenames

    # Regex helper to parse page source numbers (e.g. 'p. [12]', 'pg 55', 'Page 11-13')
    def extract_pages(text: str) -> set:
        if not text:
            return set()
        pages = set()
        page_pattern = re.compile(r'\b(?:pages?|p(?:g)?\.?)\s*\[?([\d\s~,-]+)\]?', re.IGNORECASE)
        for match in page_pattern.finditer(text):
            nums = re.findall(r'\d+', match.group(1))
            for num in nums:
                pages.add(f"page_{int(num)}")
        return pages

    expected_figs = extract_figures(expected)
    chatbot_figs = extract_figures(chatbot_resp)

    expected_files = extract_filenames(expected)
    chatbot_files = extract_filenames(chatbot_resp)

    expected_pages = extract_pages(expected)
    chatbot_pages = extract_pages(chatbot_resp)

    # Perform set comparisons to verify exact match
    figs_match = (expected_figs == chatbot_figs)
    files_match = (expected_files == chatbot_files)
    pages_match = (expected_pages == chatbot_pages)

    if figs_match and files_match and pages_match:
        found_details = []
        if expected_figs:
            found_details.append(f"Figures: {', '.join(sorted(list(expected_figs)))}")
        if expected_files:
            found_details.append(f"Images: {', '.join(sorted(list(expected_files)))}")
        if expected_pages:
            found_details.append(f"Pages: {', '.join(sorted(list(expected_pages)))}")
        
        if found_details:
            note = f"D6 (Image Accuracy): References match exactly ({'; '.join(found_details)})."
        else:
            note = "D6 (Image Accuracy): No image, figure, or page references required."
        return 5, note, None

    # Compile mismatch details and actionable improvement guidance if comparisons fail
    mismatches = []
    suggestions = []
    
    if not figs_match:
        exp_str = ", ".join(sorted(list(expected_figs))) if expected_figs else "none"
        bot_str = ", ".join(sorted(list(chatbot_figs))) if chatbot_figs else "none"
        mismatches.append(f"Figures mismatch (Expected: {exp_str}, Found: {bot_str})")
        suggestions.append(f"Include the correct figure reference(s): {exp_str}")
        
    if not files_match:
        exp_str = ", ".join(sorted(list(expected_files))) if expected_files else "none"
        bot_str = ", ".join(sorted(list(chatbot_files))) if chatbot_files else "none"
        mismatches.append(f"Image filenames mismatch (Expected: {exp_str}, Found: {bot_str})")
        suggestions.append(f"Ensure the correct image files are linked: {exp_str}")
        
    if not pages_match:
        exp_str = ", ".join(sorted(list(expected_pages))) if expected_pages else "none"
        bot_str = ", ".join(sorted(list(chatbot_pages))) if chatbot_pages else "none"
        mismatches.append(f"Page references mismatch (Expected: {exp_str}, Found: {bot_str})")
        suggestions.append(f"Verify correct page source citation: {exp_str}")

    note = f"D6 (Image Accuracy): Mismatch detected. {'; '.join(mismatches)}."
    suggestion = f"Fix document references. " + " ".join(suggestions)
    return 1, note, suggestion

async def run_evaluation(
    questions: List[Any],
    chatbot_url: Optional[str] = None,
    http_request: Optional[Request] = None,
    judge_model: Optional[str] = None,
    api_key: Optional[str] = None,
    provider: Optional[str] = None,
    selected_criteria: Optional[List[Any]] = None
) -> Report:
    """
    Orchestrates the asynchronous evaluation pipeline with dynamic criteria and BYOK model settings.
    """
    judge_model = judge_model or os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    if not questions:
        raise ValueError("Question list is required and cannot be empty.")

    if not chatbot_url or not chatbot_url.strip():
        raise ValueError("Chatbot URL is required to run the evaluation.")

    # 1. Pre-flight check: query the chatbot with the first question to test connection.
    first_q = questions[0]
    first_q_text = getattr(first_q, "question", None) or first_q.get("question")
    first_q_id = getattr(first_q, "id", None) or first_q.get("id")
    
    url = chatbot_url
    logger.info(f"Running pre-flight check on chatbot endpoint {url} using first question {first_q_id}...")
    first_resp = await chatbot_client.get_chatbot_response(first_q_text, chatbot_url=chatbot_url)
    if first_resp.startswith("Chatbot unavailable"):
        logger.error(f"Pre-flight check failed for chatbot endpoint at {url}. Response: {first_resp}")
        raise ValueError(f"Chatbot endpoint at {url} is unreachable or offline. Connection test failed.")
    logger.info("Pre-flight check passed successfully. Commencing full evaluation.")

    results = []
    watcher_task = None

    # Determine if D6 (programmatic reference check) is active
    d6_active = False
    if selected_criteria:
        for c in selected_criteria:
            k = getattr(c, "key", None) or (c.get("key") if isinstance(c, dict) else None)
            is_prog = getattr(c, "is_programmatic", False) or (c.get("is_programmatic") if isinstance(c, dict) else False)
            if k == "D6" or is_prog:
                d6_active = True
                break
    else:
        d6_active = True  # Default legacy mode includes D6

    # Start watcher loop task if request object is available
    if http_request:
        async def watch_disconnect():
            try:
                while True:
                    if await http_request.is_disconnected():
                        logger.info("Watcher detected client disconnect. Cancelling evaluation task.")
                        eval_task.cancel()
                        break
                    await asyncio.sleep(0.2)
            except asyncio.CancelledError:
                pass

        eval_task = asyncio.current_task()
        watcher_task = asyncio.create_task(watch_disconnect())

    try:
        try:
            for q_data in questions:
                if http_request and await http_request.is_disconnected():
                    logger.info("Client disconnected. Cancelling evaluation run.")
                    raise asyncio.CancelledError()

                q_id = getattr(q_data, "id", None) or q_data.get("id")
                q_text = getattr(q_data, "question", None) or q_data.get("question")
                expected = getattr(q_data, "expected_answer", None) or q_data.get("expected_answer")

                logger.info(f"Evaluating question {q_id}...")
                
                t_start = time.perf_counter()
                chatbot_resp = await chatbot_client.get_chatbot_response(q_text, chatbot_url=chatbot_url)
                t_end = time.perf_counter()
                latency_ms = round((t_end - t_start) * 1000, 1)
                
                # Grade response using LLM judge with BYOK & dynamic criteria
                eval_scores = await llm_judge.evaluate_response(
                    question=q_text,
                    expected_answer=expected,
                    chatbot_response=chatbot_resp,
                    model_name=judge_model,
                    api_key=api_key,
                    provider=provider,
                    selected_criteria=selected_criteria
                )
                
                # Check programmatic D6 if active
                if d6_active:
                    d6_score, d6_note, d6_suggestion = calculate_image_accuracy(expected, chatbot_resp)
                    eval_scores["D6"] = d6_score
                    if "notes" not in eval_scores:
                        eval_scores["notes"] = []
                    eval_scores["notes"].append(d6_note)
                    if d6_suggestion:
                        if "suggestions" not in eval_scores:
                            eval_scores["suggestions"] = []
                        eval_scores["suggestions"].append(d6_suggestion)

                notes_list = eval_scores.pop("notes", [])
                suggestions_list = eval_scores.pop("suggestions", [])

                # Map extracted scores into DimensionScores dictionary
                scores_map = {k: int(v) for k, v in eval_scores.items() if isinstance(v, (int, float))}
                
                llm_scores = DimensionScores(
                    D1=scores_map.get("D1", 5),
                    D2=scores_map.get("D2", 5),
                    D3=scores_map.get("D3", 5),
                    D4=scores_map.get("D4", 5),
                    D5=scores_map.get("D5", 5),
                    D6=scores_map.get("D6", 5),
                    scores=scores_map
                )
                
                notes_str = "; ".join(notes_list) if notes_list else None

                # Compute arithmetic mean over active score keys
                if scores_map:
                    overall_score = sum(scores_map.values()) / float(len(scores_map))
                else:
                    overall_score = 3.0

                if overall_score >= 4.0:
                    result_status = "pass"
                elif overall_score >= 3.0:
                    result_status = "warning"
                else:
                    result_status = "fail"

                q_result = QuestionResult(
                    id=q_id,
                    question=q_text,
                    expected_answer=expected,
                    chatbot_response=chatbot_resp,
                    llm_scores=llm_scores,
                    human_scores=None,
                    overall_score=round(overall_score, 2),
                    review_status="pending",
                    reviewer_notes=notes_str,
                    result_status=result_status,
                    suggestions=suggestions_list,
                    latency_ms=latency_ms,
                    judge_model=judge_model,
                    criteria_used=selected_criteria
                )
                results.append(q_result)
                
        except asyncio.CancelledError:
            logger.info(f"Evaluation task cancelled by user. Evaluated {len(results)} questions so far.")
            if results:
                summary_data = report_generator.compute_summary(results)
                report_id = report_generator.generate_report_id()
                created_at = datetime.now(timezone.utc).isoformat()

                report = Report(
                    report_id=report_id,
                    created_at=created_at,
                    total_questions=len(questions),
                    completed_count=len(results),
                    status="cancelled",
                    average_score=summary_data["average_score"],
                    pass_rate=summary_data["pass_rate"],
                    failure_count=summary_data["failure_count"],
                    pending_reviews=summary_data["pending_reviews"],
                    reviewed_count=summary_data["reviewed_count"],
                    average_latency_ms=summary_data["average_latency_ms"],
                    results=results,
                    judge_model=judge_model,
                    criteria_used=selected_criteria
                )
                save_report(report)
                logger.info(f"Saved partial evaluation report {report_id} with {len(results)} items.")
            raise

        summary_data = report_generator.compute_summary(results)
        report_id = report_generator.generate_report_id()
        created_at = datetime.now(timezone.utc).isoformat()

        report = Report(
            report_id=report_id,
            created_at=created_at,
            total_questions=len(questions),
            completed_count=len(results),
            status="completed",
            average_score=summary_data["average_score"],
            pass_rate=summary_data["pass_rate"],
            failure_count=summary_data["failure_count"],
            pending_reviews=summary_data["pending_reviews"],
            reviewed_count=summary_data["reviewed_count"],
            average_latency_ms=summary_data["average_latency_ms"],
            results=results,
            judge_model=judge_model,
            criteria_used=selected_criteria
        )

        return report


    finally:
        # Cancel disconnect watcher to clean up resources
        if watcher_task and not watcher_task.done():
            watcher_task.cancel()

