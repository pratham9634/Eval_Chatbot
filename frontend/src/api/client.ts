/**
 * @file client.ts
 * @description HTTP fetch wrapper library interacting with the FastAPI backend.
 * Provides client helpers to manage evaluations, load reports, upload questions,
 * submit human reviewer overrides, and handle browser file download attachments.
 */

import { Report, ReportSummary, QuestionResult, ReviewUpdate } from '../types/report';

// Base API endpoint URL parsed from environment variable (defaults to relative host)
const API_URL = import.meta.env.VITE_API_URL || '';

/**
 * Handles validation checks on fetch Responses, parses errors from body detail keys,
 * and handles deserialization of successful JSON payloads.
 * 
 * @template T Expected response type.
 * @param response Fetch API Response object.
 * @throws Error containing server side details message.
 */
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let errMsg = `Request failed with status ${response.status}`;
    try {
      const errBody = await response.json();
      errMsg = errBody.detail || errMsg;
    } catch {
      // Ignore JSON parse errors if error payload is plain text
    }
    throw new Error(errMsg);
  }
  return response.json() as Promise<T>;
}

/**
 * Fetches the catalog list of historical evaluation summaries.
 */
export async function getReports(): Promise<ReportSummary[]> {
  const response = await fetch(`${API_URL}/api/reports`);
  return handleResponse<ReportSummary[]>(response);
}

/**
 * Fetches the full results and details matching a specific report ID.
 * 
 * @param reportId The report target identifier.
 */
export async function getReport(reportId: string): Promise<Report> {
  const response = await fetch(`${API_URL}/api/reports/${reportId}`);
  return handleResponse<Report>(response);
}

/**
 * Fetches available evaluation criteria presets and definitions.
 */
export async function getCriteriaPresets(): Promise<{ criteria: any[]; presets: Record<string, any> }> {
  const response = await fetch(`${API_URL}/api/criteria/presets`);
  return handleResponse<{ criteria: any[]; presets: Record<string, any> }>(response);
}

/**
 * Initiates an evaluation run against a chatbot API.
 */
export async function runEvaluation(
  questions: any[],
  chatbotUrl?: string,
  judgeModel?: string,
  apiKey?: string,
  provider?: string,
  selectedCriteria?: any[]
): Promise<{ evaluation_id: string; message: string }> {
  const response = await fetch(`${API_URL}/api/evaluate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ 
      questions, 
      chatbot_url: chatbotUrl || null,
      judge_model: judgeModel || null,
      api_key: apiKey || null,
      provider: provider || 'openai',
      selected_criteria: selectedCriteria || null
    }),
  });
  return handleResponse<{ evaluation_id: string; message: string }>(response);
}


/**
 * Requests abort or cancellation on a running background task.
 * 
 * @param evaluationId UUID of the evaluation run.
 */
export async function cancelEvaluation(evaluationId: string): Promise<{ evaluation_id: string; status: string }> {
  const response = await fetch(`${API_URL}/api/evaluate/${evaluationId}/cancel`, {
    method: 'POST',
  });
  return handleResponse<{ evaluation_id: string; status: string }>(response);
}

/**
 * Polls status verification (completed or running) for a specific evaluation task.
 * 
 * @param evaluationId UUID identifier.
 */
export async function getEvaluationStatus(evaluationId: string): Promise<{ evaluation_id: string; status: string }> {
  const response = await fetch(`${API_URL}/api/evaluate/${evaluationId}/status`);
  return handleResponse<{ evaluation_id: string; status: string }>(response);
}

/**
 * Uploads a custom json question bank to overwrite the seed bank questions list.
 * 
 * @param questions Array of question prompt schemas.
 */
export async function uploadQuestions(questions: any[]): Promise<{ message: string }> {
  const response = await fetch(`${API_URL}/api/questions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(questions),
  });
  return handleResponse<{ message: string }>(response);
}

/**
 * Submits an overrides payload for an individual question, recalculating report scores.
 * 
 * @param reportId ID of the parent report.
 * @param questionId ID of the question.
 * @param update Review update payload containing scores and notes overrides.
 */
export async function updateReview(
  reportId: string,
  questionId: string,
  update: ReviewUpdate
): Promise<QuestionResult> {
  const response = await fetch(`${API_URL}/api/reports/${reportId}/review/${questionId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(update),
  });
  return handleResponse<QuestionResult>(response);
}

/**
 * Programmatically triggers file download of report JSON data.
 * Instantiates an in-memory HTML anchor link, sets download attributes, click-simulates,
 * and clears the DOM node reference to prevent leakage.
 * 
 * @param reportId ID target.
 */
export function exportJson(reportId: string): void {
  const url = `${API_URL}/api/reports/${reportId}/export/json`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${reportId}.json`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Programmatically triggers browser download of report data formatted as CSV.
 * 
 * @param reportId ID target.
 */
export function exportCsv(reportId: string): void {
  const url = `${API_URL}/api/reports/${reportId}/export/csv`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${reportId}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Programmatically triggers browser download of generated PDF report graphics.
 * 
 * @param reportId ID target.
 */
export function exportPdf(reportId: string): void {
  const url = `${API_URL}/api/reports/${reportId}/export/pdf`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `${reportId}.pdf`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Deletes a report file permanently from backend disk storage.
 * 
 * @param reportId ID string.
 */
export async function deleteReport(reportId: string): Promise<{ message: string }> {
  const response = await fetch(`${API_URL}/api/reports/${reportId}`, {
    method: 'DELETE',
  });
  return handleResponse<{ message: string }>(response);
}



