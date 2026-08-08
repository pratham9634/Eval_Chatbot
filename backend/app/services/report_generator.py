"""
Service containing helpers to calculate report aggregates and generate report identifiers.

Computes metrics (pass rate, failure counts, latency averages) across question result lists
and generates unique, time-stamped report keys.
"""

import uuid
from datetime import datetime
from typing import List
from app.schemas.report import QuestionResult

def compute_summary(results: List[QuestionResult]) -> dict:
    """
    Computes aggregated performance metrics from a list of question results.
    
    Aggregate formulas:
    - Average score: Mean overall rating across all results.
    - Pass Rate: Percentage (0-100) of items that are classified as 'pass'.
    - Average Latency: Mean chatbot response latency, excluding results without latency values.
    
    Args:
        results: List of QuestionResult schemas containing evaluation details.
        
    Returns:
        dict: A dictionary of key metrics summaries.
    """
    total_questions = len(results)
    if total_questions == 0:
        return {
            "total_questions": 0,
            "average_score": 0.0,
            "pass_rate": 0.0,
            "failure_count": 0,
            "pending_reviews": 0,
            "reviewed_count": 0,
            "average_latency_ms": None
        }

    # Sum up overall ratings to compute the mean average
    average_score = sum(r.overall_score for r in results) / total_questions
    
    # Calculate statuses counts
    pass_count = sum(1 for r in results if r.result_status == "pass")
    failure_count = sum(1 for r in results if r.result_status == "fail")
    pending_reviews = sum(1 for r in results if r.review_status == "pending")
    reviewed_count = sum(1 for r in results if r.review_status in ("reviewed", "approved"))

    # Pass rate represents the percentage of questions matching 'pass' category bounds (score >= 4.0)
    pass_rate = (pass_count / total_questions) * 100.0

    # Calculate average latency based only on items that have recorded latency values
    latency_values = [r.latency_ms for r in results if r.latency_ms is not None]
    average_latency_ms = round(sum(latency_values) / len(latency_values), 1) if latency_values else None

    return {
        "total_questions": total_questions,
        "average_score": round(average_score, 2),
        "pass_rate": round(pass_rate, 2),
        "failure_count": failure_count,
        "pending_reviews": pending_reviews,
        "reviewed_count": reviewed_count,
        "average_latency_ms": average_latency_ms
    }

def generate_report_id() -> str:
    """
    Generates a unique timestamped identifier for a new report.
    
    Format:
        report_YYYYMMDD_HHMMSS_<6-char random hex suffix>
        (e.g. report_20260620_094257_337d5f)
        
    Returns:
        str: Unique report key.
    """
    now = datetime.now()
    suffix = uuid.uuid4().hex[:6]
    return now.strftime(f"report_%Y%m%d_%H%M%S_{suffix}")

