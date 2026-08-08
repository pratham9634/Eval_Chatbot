"""
Pydantic schemas and data models representing evaluation results and reports.

This module defines the structured data contract between the backend endpoints
and the React frontend client, enforcing validation rules and property documentation.
"""

from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal

class CriterionDefinition(BaseModel):
    """
    Schema defining an evaluation criterion.
    """
    key: str = Field(..., description="Unique key for the criterion (e.g. groundedness, truthfulness, D1)")
    label: str = Field(..., description="Human readable label (e.g. Groundedness, Truthfulness)")
    description: str = Field(..., description="Explanation of what this criterion evaluates")
    prompt_rubric: Optional[str] = Field(None, description="Detailed rubric instructions for the LLM judge")
    is_custom: bool = Field(default=False, description="Flag indicating if criterion is user-defined")
    is_programmatic: bool = Field(default=False, description="Flag indicating if criterion uses backend regex (e.g. D6 visual citations)")

class DimensionScores(BaseModel):
    """
    Evaluation scores container supporting both legacy D1-D6 fixed fields
    and dynamic criteria dictionaries.
    """
    D1: Optional[int] = Field(default=5, ge=1, le=5)
    D2: Optional[int] = Field(default=5, ge=1, le=5)
    D3: Optional[int] = Field(default=5, ge=1, le=5)
    D4: Optional[int] = Field(default=5, ge=1, le=5)
    D5: Optional[int] = Field(default=5, ge=1, le=5)
    D6: Optional[int] = Field(default=5, ge=1, le=5)
    scores: Dict[str, int] = Field(default_factory=dict, description="Dynamic map of criterion_key -> score (1-5)")

    def get_score(self, key: str) -> int:
        """Helper to get a score by key from scores dict or attribute fallback."""
        if self.scores and key in self.scores:
            return self.scores[key]
        val = getattr(self, key, None)
        if val is not None:
            return val
        return 5

class QuestionResult(BaseModel):
    """
    Detailed evaluation results for a single question.
    """
    id: str
    question: str
    expected_answer: str
    chatbot_response: str
    llm_scores: DimensionScores
    human_scores: Optional[DimensionScores] = None
    overall_score: float
    review_status: Literal["pending", "reviewed", "approved"]
    reviewer_notes: Optional[str] = None
    result_status: Literal["pass", "warning", "fail"]
    suggestions: Optional[List[str]] = Field(default_factory=list)
    latency_ms: Optional[float] = None
    judge_model: Optional[str] = "gpt-4o-mini"
    criteria_used: Optional[List[CriterionDefinition]] = Field(default_factory=list)

class ReportSummary(BaseModel):
    """
    Aggregated summary and metadata statistics for an evaluation report.
    """
    report_id: str
    created_at: str  # ISO timestamp
    total_questions: int
    completed_count: Optional[int] = None
    status: Optional[Literal["completed", "cancelled"]] = "completed"
    average_score: float
    pass_rate: float
    failure_count: int
    pending_reviews: int
    reviewed_count: int
    average_latency_ms: Optional[float] = None
    judge_model: Optional[str] = "gpt-4o-mini"
    criteria_used: Optional[List[CriterionDefinition]] = Field(default_factory=list)

class Report(ReportSummary):
    """
    A complete evaluation report structure combining overview statistics
    and the full list of question-level grading results.
    """
    results: List[QuestionResult]


