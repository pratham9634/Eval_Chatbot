"""
API Router handling human-in-the-loop reviewer updates.

This router manages reviewer score overrides and updates for evaluated questions,
automatically triggering recalculations of the overall question rating, result status,
and report-level statistics before saving changes back to disk storage.
"""

import logging
from fastapi import APIRouter, HTTPException, status
from app.schemas.report import QuestionResult
from app.schemas.review import ReviewUpdate
from app.utils import file_handler
from app.services import report_generator

logger = logging.getLogger("app.api.review")
router = APIRouter()

@router.put("/reports/{report_id}/review/{question_id}", response_model=QuestionResult)
def review_question(report_id: str, question_id: str, update: ReviewUpdate):
    """
    Submits a human review override for a specific evaluated question.
    
    Applies custom dimension scores, appends reviewer notes, updates status,
    and recalculates:
    - The overall question rating as the average of the 6 dimensions (D1-D6).
      Uses the human override scores if present, otherwise falls back to LLM judge ratings.
    - The final result threshold status (pass, warning, or fail).
    - The overall report-level summary metrics (averages, pass rates, etc.).
    
    Args:
        report_id: The ID identifier of the report file.
        question_id: The unique ID string of the question to update.
        update: The payload containing human score overrides, notes, and review status.
        
    Returns:
        QuestionResult: The updated, recalculated question result model.
        
    Raises:
        HTTPException: 404 if report or question is not found; 500 for write or calculation failures.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
            
        report = file_handler.load_report(report_id)
        
        # Locate the targeted question result item from the report's results array
        target_q = None
        for q in report.results:
            if q.id == question_id:
                target_q = q
                break
                
        if not target_q:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Question {question_id} not found in report {report_id}"
            )
            
        # Update human scores overrides if provided in the request payload
        if update.human_scores is not None:
            target_q.human_scores = update.human_scores
            
        # Update reviewer feedback text comments if provided
        if update.reviewer_notes is not None:
            target_q.reviewer_notes = update.reviewer_notes
            
        # Update review workflow status (e.g. reviewed, approved)
        target_q.review_status = update.review_status
        
        # Determine active score source (use human scores override if present, else fallback to LLM judge scores)
        active_scores = target_q.human_scores if target_q.human_scores is not None else target_q.llm_scores
        scores_list = [
            active_scores.D1,
            active_scores.D2,
            active_scores.D3,
            active_scores.D4,
            active_scores.D5,
            getattr(active_scores, 'D6', 5)  # Fallback to default score of 5 if D6 is missing
        ]
        # Recalculate average across the 6 dimensions, rounded to 2 decimal places
        target_q.overall_score = round(sum(scores_list) / 6.0, 2)
        
        # Recompute result_status category using strict rating bounds
        # - score >= 4.0: pass
        # - 3.0 <= score < 4.0: warning
        # - score < 3.0: fail
        if target_q.overall_score >= 4.0:
            target_q.result_status = "pass"
        elif target_q.overall_score >= 3.0:
            target_q.result_status = "warning"
        else:
            target_q.result_status = "fail"
            
        # Recompute report-level summary aggregations reflecting the new override
        summary_data = report_generator.compute_summary(report.results)
        report.total_questions = summary_data["total_questions"]
        report.average_score = summary_data["average_score"]
        report.pass_rate = summary_data["pass_rate"]
        report.failure_count = summary_data["failure_count"]
        report.pending_reviews = summary_data["pending_reviews"]
        report.reviewed_count = summary_data["reviewed_count"]
        
        # Commit updated report JSON to disk
        file_handler.save_report(report)
        logger.info(f"Updated and saved report {report_id} following human review of {question_id}")
        
        return target_q
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error during human review submission: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to submit review: {str(e)}"
        )

