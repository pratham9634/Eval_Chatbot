"""
Pydantic schema representing human review updates submitted via the UI.

Contains the fields that an auditor is authorized to modify during human-in-the-loop validation.
"""

from pydantic import BaseModel
from typing import Optional, Literal
from app.schemas.report import DimensionScores

class ReviewUpdate(BaseModel):
    """
    Payload for submitting overrides or corrections to a question's grading.
    
    Attributes:
        human_scores: Override score values for dimensions D1-D6.
        reviewer_notes: Additional observations or explanation comments.
        review_status: Review pipeline workflow state transition ('reviewed' or 'approved').
    """
    human_scores: Optional[DimensionScores] = None
    reviewer_notes: Optional[str] = None
    review_status: Literal["reviewed", "approved"]

