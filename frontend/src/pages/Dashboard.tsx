/**
 * @file Dashboard.tsx
 * @description The main page controller for the Chatbot Evaluation Platform.
 * Orchestrates global application states, coordinating:
 * - Sidebar inputs, question file uploads, and historical catalog listings.
 * - Stat metric cards and Recharts analytics.
 * - Results lists datatables and reviewer override modules.
 * - Background task status polling (via setInterval queries against the API).
 * - Client-side state updates and statistics re-computations for fast UI rendering.
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import { Sidebar } from "../components/Sidebar";
import { SummaryCards } from "../components/SummaryCards";
import { DimensionChart } from "../components/DimensionChart";
import { ResultsTable } from "../components/ResultsTable";
import { ReviewPanel } from "../components/ReviewPanel";
import {
  getReports,
  getReport,
  runEvaluation,
  cancelEvaluation,
  getEvaluationStatus,
  exportJson,
  exportCsv,
  exportPdf,
  deleteReport,
} from "../api/client";
import { Report, ReportSummary, QuestionResult } from "../types/report";
import {
  Download,
  AlertCircle,
  FileJson,
  FileSpreadsheet,
  FileText,
  Trash2,
  Compass,
  Loader2,
} from "lucide-react";
import { clsx } from "clsx";

export const Dashboard: React.FC = () => {
  // --- Platform States ---
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<Report | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // Track uploaded custom question files
  const [uploadedQuestions, setUploadedQuestions] = useState<any[]>([]);
  const [uploadedFilename, setUploadedFilename] = useState<string>("");

  // Loading and alert banners states
  const [loadingReports, setLoadingReports] = useState(true);
  const [loadingReportDetails, setLoadingReportDetails] = useState(false);
  const [isRunningEvaluation, setIsRunningEvaluation] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  
  // Asynchronous workers referencing pointers
  const activeEvaluationIdRef = useRef<string | null>(null);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Callback to receive question banks loaded from Sidebar uploader
  const handleQuestionsLoaded = (questions: any[], filename?: string) => {
    setUploadedQuestions(questions);
    if (filename) {
      setUploadedFilename(filename);
    }
  };

  // Fetch report catalogs summaries list on mount
  useEffect(() => {
    fetchReportSummaries(true);
  }, []);

  // Fetch full details whenever the user selects a different report ID
  useEffect(() => {
    if (selectedReportId) {
      fetchReportDetails(selectedReportId);
    } else {
      setSelectedReport(null);
      setSelectedQuestionId(null);
    }
  }, [selectedReportId]);

  // Clean up status polling timers on component destruction to prevent leaks
  useEffect(() => {
    return () => {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
      }
    };
  }, []);

  /**
   * Fetches report summaries catalog lists from API.
   * Optionally auto-selects the first (newest) item.
   */
  const fetchReportSummaries = async (autoSelectNewest = false) => {
    setLoadingReports(true);
    setErrorMessage(null);
    try {
      const summaries = await getReports();
      setReports(summaries);

      if (autoSelectNewest && summaries.length > 0) {
        setSelectedReportId(summaries[0].report_id);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to retrieve evaluations list.");
    } finally {
      setLoadingReports(false);
    }
  };

  /**
   * Fetches full audit details and results arrays for a specific report.
   */
  const fetchReportDetails = async (id: string) => {
    setLoadingReportDetails(true);
    setErrorMessage(null);
    try {
      const details = await getReport(id);
      setSelectedReport(details);
      setSelectedQuestionId(null); // Reset active selected question preview
    } catch (err: any) {
      setErrorMessage(
        err.message || `Failed to load details for report: ${id}`,
      );
    } finally {
      setLoadingReportDetails(false);
    }
  };

  /**
   * Stops the active polling interval timer hook.
   */
  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
  }, []);

  /**
   * Launches a recurring 2-second status poll tracking evaluation progress.
   * Triggers reload of summaries when the status returns 'completed'.
   */
  const startPolling = useCallback((evaluationId: string) => {
    stopPolling();
    pollingRef.current = setInterval(async () => {
      try {
        const statusResp = await getEvaluationStatus(evaluationId);
        if (statusResp.status === 'completed') {
          stopPolling();
          activeEvaluationIdRef.current = null;
          setIsRunningEvaluation(false);
          // Reload summaries catalog and auto-select the newly generated report
          await fetchReportSummaries(true);
        }
      } catch {
        // Retry silently on next polling block
      }
    }, 2000);
  }, [stopPolling]);

  /**
   * Dispatches custom questions list to backend API evaluation queue.
   */
  const handleRunEvaluation = async (
    chatbotUrl?: string,
    judgeModel?: string,
    apiKey?: string,
    provider?: string,
    selectedCriteria?: any[]
  ) => {
    setIsRunningEvaluation(true);
    setErrorMessage(null);
    
    try {
      const response = await runEvaluation(
        uploadedQuestions,
        chatbotUrl,
        judgeModel,
        apiKey,
        provider,
        selectedCriteria
      );
      activeEvaluationIdRef.current = response.evaluation_id;
      startPolling(response.evaluation_id); // Start status monitoring loop
    } catch (err: any) {
      setIsRunningEvaluation(false);
      setErrorMessage(err.message || "Failed to run evaluation.");
    }
  };


  /**
   * Dispatches abort signal to cancel a running evaluation process.
   */
  const handleCancelEvaluation = async () => {
    const evaluationId = activeEvaluationIdRef.current;
    if (!evaluationId) return;
    
    try {
      await cancelEvaluation(evaluationId);
      stopPolling();
      activeEvaluationIdRef.current = null;
      setIsRunningEvaluation(false);
      // Wait for backend cancellation blocks to write partial results
      await new Promise((resolve) => setTimeout(resolve, 1500));
      // Reload reports summaries list
      await fetchReportSummaries(true);
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to cancel evaluation.");
    }
  };

  /**
   * Dispatches deletion request, purging report JSON data files.
   */
  const handleDeleteReport = async (reportId: string) => {
    setErrorMessage(null);
    try {
      await deleteReport(reportId);

      // Filter local reports summaries lists
      const remainingReports = reports.filter((r) => r.report_id !== reportId);
      setReports(remainingReports);

      // Swap selection highlights to next newest item, or empty
      if (remainingReports.length > 0) {
        setSelectedReportId(remainingReports[0].report_id);
      } else {
        setSelectedReportId(null);
        setSelectedReport(null);
      }
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to delete report.");
    }
  };

  /**
   * Local calculations sync helper.
   * Re-evaluates report statistical aggregates on the client side when human reviewers
   * submit score modifications, keeping UI graphics/bars responsive before API refreshes.
   */
  const handleReviewUpdated = (updatedResult: QuestionResult) => {
    if (!selectedReport) return;

    // 1. Swap in updated question overrides item
    const updatedResults = selectedReport.results.map((r) =>
      r.id === updatedResult.id ? updatedResult : r,
    );

    // 2. Recompute report metrics aggregates
    const total = updatedResults.length;
    const avgScore = updatedResults.reduce((acc, r) => acc + r.overall_score, 0) / total;
    const passCount = updatedResults.filter((r) => r.result_status === "pass").length;
    const failureCount = updatedResults.filter((r) => r.result_status === "fail").length;
    const pendingReviews = updatedResults.filter((r) => r.review_status === "pending").length;
    const reviewedCount = updatedResults.filter((r) => r.review_status !== "pending").length;
    const passRate = (passCount / total) * 100;

    const updatedReport: Report = {
      ...selectedReport,
      total_questions: selectedReport.total_questions,
      average_score: avgScore,
      pass_rate: passRate,
      failure_count: failureCount,
      pending_reviews: pendingReviews,
      reviewed_count: reviewedCount,
      results: updatedResults,
    };

    // Commit updated report model to dashboard view state
    setSelectedReport(updatedReport);

    // Sync metrics modifications in sidebar listing previews arrays
    setReports((prevSummaries) =>
      prevSummaries.map((summary) =>
        summary.report_id === selectedReport.report_id
          ? {
              ...summary,
              average_score: avgScore,
              pass_rate: passRate,
              failure_count: failureCount,
              pending_reviews: pendingReviews,
              reviewed_count: reviewedCount,
            }
          : summary,
      ),
    );
  };

  // Locate result details matching the active question selection ID
  const activeQuestion =
    selectedReport?.results.find((q) => q.id === selectedQuestionId) || null;

  return (
    <div className="flex flex-col lg:flex-row h-screen w-screen overflow-hidden bg-gradient-to-br from-indigo-50/20 via-slate-50 to-violet-50/30 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-300">
      {/* Left Navigation and Configs Sidebar */}
      <Sidebar
        reports={reports}
        selectedId={selectedReportId}
        onSelect={setSelectedReportId}
        onRunEvaluation={handleRunEvaluation}
        onCancelEvaluation={handleCancelEvaluation}
        isRunning={isRunningEvaluation}
        questions={uploadedQuestions}
        onQuestionsLoaded={handleQuestionsLoaded}
        uploadedFilename={uploadedFilename}
      />

      {/* Main Workspace Area */}
      <main className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-gradient-to-br from-indigo-50/25 via-slate-50/50 to-violet-50/30 dark:from-slate-950 dark:via-slate-950 dark:to-slate-950 transition-colors duration-300">
        {/* Global Error Banner */}
        {errorMessage && (
          <div className="bg-red-550/10 border-b border-red-200 dark:border-red-500/20 text-red-700 dark:text-red-400 px-6 py-3 text-xs flex items-center justify-between animate-in slide-in-from-top">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-slate-550 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-900 px-2 py-1 rounded text-xxs font-bold transition-colors cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Workspace Display Conditionals */}
        {loadingReports ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-indigo-650 dark:text-indigo-400 animate-spin" />
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              Loading evaluations history...
            </span>
          </div>
        ) : !selectedReportId ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 animate-in fade-in duration-300">
            <div className="w-16 h-16 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-3xl mb-4 shadow-sm">
              🎯
            </div>
            <h2 className="text-sm font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
              No Report Selected
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-455 mt-1.5 max-w-sm">
              Select an existing evaluation from the sidebar list or run a new
              assessment to inspect performance.
            </p>
          </div>
        ) : loadingReportDetails ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-3">
            <Loader2 className="w-8 h-8 text-indigo-650 dark:text-indigo-400 animate-spin" />
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">
              Loading report {selectedReportId}...
            </span>
          </div>
        ) : selectedReport ? (
          // Scrollable report details view dashboard panel
          <div className="flex-1 flex flex-col overflow-y-auto px-6 py-5 space-y-6">
            {/* Report Header Information & Exporters Buttons */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-slate-900 pb-4 gap-4">
              <div>
                <h2 className="text-base font-extrabold tracking-wide text-slate-850 dark:text-slate-100 flex items-center space-x-2">
                  <Compass className="w-5 h-5 text-indigo-655 dark:text-indigo-400" />
                  <span>Report: {selectedReport.report_id}</span>
                  {selectedReport.status === 'cancelled' && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xxs font-bold bg-red-100 dark:bg-red-955/40 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50 animate-pulse ml-2">
                      Cancelled ({selectedReport.completed_count}/{selectedReport.total_questions})
                    </span>
                  )}
                </h2>
                <span className="text-xxs text-slate-500 dark:text-slate-455 mt-1 block font-mono">
                  Created At:{" "}
                  {new Date(selectedReport.created_at).toLocaleString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    day: "2-digit",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: true,
                  })}
                </span>
              </div>

              {/* Exporters File download links */}
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <button
                  onClick={() => exportJson(selectedReport.report_id)}
                  className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-indigo-50/10 dark:hover:bg-slate-850 hover:border-indigo-200/50 dark:hover:border-slate-700 text-xs font-semibold text-slate-705 dark:text-slate-300 py-1.5 px-3 rounded-lg shadow-sm hover:shadow transition-all duration-200 cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-amber-500" />
                  <span>Export JSON</span>
                </button>
                <button
                  onClick={() => exportCsv(selectedReport.report_id)}
                  className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-indigo-50/10 dark:hover:bg-slate-855 hover:border-indigo-200/50 dark:hover:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 py-1.5 px-3 rounded-lg shadow-sm hover:shadow transition-all duration-200 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-500" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => exportPdf(selectedReport.report_id)}
                  className="flex items-center space-x-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-indigo-50/10 dark:hover:bg-slate-850 hover:border-indigo-200/50 dark:hover:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 py-1.5 px-3 rounded-lg shadow-sm hover:shadow transition-all duration-200 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-rose-600 dark:text-rose-500" />
                  <span>Export PDF</span>
                </button>
                <button
                  onClick={() => setShowDeleteModal(true)}
                  className="flex items-center space-x-1.5 bg-red-50 dark:bg-slate-900 border border-red-200 dark:border-slate-800 hover:bg-red-100/70 dark:hover:bg-red-955/20 text-xs font-semibold text-red-650 dark:text-red-350 py-1.5 px-3 rounded-lg shadow-sm hover:shadow transition-all duration-205 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                  <span>Delete Report</span>
                </button>
              </div>
            </div>

            {/* Aggregated Stat Cards Widgets */}
            <SummaryCards report={selectedReport} />

            {/* Dimension Radar/Bar Charts */}
            <DimensionChart report={selectedReport} />

            {/* Results Grid Table + Human Review overrides drawer */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div
                className={clsx(
                  "transition-all duration-300 h-full",
                  activeQuestion
                    ? "lg:col-span-7 xl:col-span-8"
                    : "lg:col-span-12",
                )}
              >
                <ResultsTable
                  results={selectedReport.results}
                  selectedId={selectedQuestionId}
                  onSelect={setSelectedQuestionId}
                />
              </div>

              {activeQuestion && (
                <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4 lg:h-[calc(100vh-60px)] h-[550px] flex flex-col overflow-hidden animate-in fade-in slide-in-from-right duration-250">
                  <ReviewPanel
                    result={activeQuestion}
                    reportId={selectedReport.report_id}
                    onUpdate={handleReviewUpdated}
                  />
                </div>
              )}
            </div>
          </div>
        ) : null}
      </main>
      
      {/* Delete Confirmation Modal Box Overlay */}
      {showDeleteModal && selectedReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-start space-x-3.5">
              <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center border border-red-200 dark:border-red-500/20 flex-shrink-0 text-red-650 dark:text-red-500">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  Delete Evaluation Report
                </h3>
                <p className="text-xxs text-slate-500 dark:text-slate-450 mt-2 leading-relaxed">
                  Are you sure you want to delete report{" "}
                  <strong className="text-slate-700 dark:text-slate-300">
                    {selectedReport.report_id}
                  </strong>
                  ? This will permanently delete the JSON audit data from disk.
                  This action is irreversible.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end space-x-2.5 mt-6 pt-4 border-t border-slate-200 dark:border-slate-800/50">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-850 hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-250 dark:border-slate-800 text-xxs font-bold text-slate-605 dark:text-slate-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleDeleteReport(selectedReport.report_id);
                  setShowDeleteModal(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xxs font-bold text-white transition-all shadow-lg shadow-red-650/15 cursor-pointer"
              >
                Yes, Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default Dashboard;
