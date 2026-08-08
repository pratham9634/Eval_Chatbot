/**
 * @file report.ts
 * @description TypeScript interface definitions for the Chatbot Evaluation Platform.
 * Outlines the data models for evaluation reports, individual question results,
 * evaluation dimension scores, and human reviewer updates.
 */

/**
 * Score ratings across the 6 evaluation dimensions.
 * Values typically range from 1 to 5.
 */
export interface CriterionDefinition {
  key: string;
  label: string;
  description: string;
  prompt_rubric?: string;
  is_custom?: boolean;
  is_programmatic?: boolean;
}

export interface DimensionScores {
  D1?: number;
  D2?: number;
  D3?: number;
  D4?: number;
  D5?: number;
  D6?: number;
  scores?: Record<string, number>;
  [key: string]: any;
}

export interface QuestionResult {
  id: string;
  question: string;
  expected_answer: string;
  chatbot_response: string;
  llm_scores: DimensionScores;
  human_scores: DimensionScores | null;
  overall_score: number;
  review_status: 'pending' | 'reviewed' | 'approved';
  reviewer_notes: string | null;
  result_status: 'pass' | 'warning' | 'fail';
  suggestions?: string[];
  latency_ms?: number | null;
  judge_model?: string;
  criteria_used?: CriterionDefinition[];
}

export interface ReportSummary {
  report_id: string;
  created_at: string;
  total_questions: number;
  completed_count?: number;
  status?: 'completed' | 'cancelled';
  average_score: number;
  pass_rate: number;
  failure_count: number;
  pending_reviews: number;
  reviewed_count: number;
  average_latency_ms?: number | null;
  judge_model?: string;
  criteria_used?: CriterionDefinition[];
}

export interface Report extends ReportSummary {
  results: QuestionResult[];
}

export interface ReviewUpdate {
  human_scores: DimensionScores | null;
  reviewer_notes: string | null;
  review_status: 'reviewed' | 'approved';
}


