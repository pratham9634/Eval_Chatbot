"""
API Router for retrieving, exporting, and deleting evaluation reports.

This module provides endpoints for:
- Querying a list of historical evaluation report summaries.
- Fetching complete structured results for a specific evaluation.
- Exporting reports as JSON, CSV, or formatted PDF documents.
- Deleting individual report files from disk persistence.
"""

import io
import csv
import logging
from typing import List
from fastapi import APIRouter, HTTPException, status, Response
from app.schemas.report import Report, ReportSummary
from app.utils import file_handler

logger = logging.getLogger("app.api.reports")
router = APIRouter()

@router.get("/reports", response_model=List[ReportSummary])
def get_reports():
    """
    Retrieves a list of all historical evaluation reports.
    
    Reads saved report JSON files from the 'reports/' directory, validates
    their basic metrics, and sorts them by date descending (newest first).
    
    Returns:
        List[ReportSummary]: A list of metadata and aggregate statistics for each report.
        
    Raises:
        HTTPException: 500 Server Error if listing files fails.
    """
    try:
        return file_handler.list_reports()
    except Exception as e:
        logger.error(f"Failed to list reports: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not load reports: {str(e)}"
        )

@router.get("/reports/{report_id}", response_model=Report)
def get_report(report_id: str):
    """
    Retrieves full details of a specific evaluation report by ID.
    
    Loads and validates the full JSON payload of the specified report,
    including individual question ratings and suggestions.
    
    Args:
        report_id: Unique string key of the report file.
        
    Returns:
        Report: The complete report schema containing aggregated statistics and list of results.
        
    Raises:
        HTTPException: 404 if the report does not exist, or 500 for parsing errors.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
        return file_handler.load_report(report_id)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to load report {report_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not load report: {str(e)}"
        )

@router.get("/reports/{report_id}/export/json")
def export_json(report_id: str):
    """
    Exports a report as a downloadable JSON file.
    
    Args:
        report_id: The ID of the report to export.
        
    Returns:
        Response: Fast API response with 'application/json' type and attachment headers.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
        report = file_handler.load_report(report_id)
        report_json = report.model_dump_json(indent=2)
        
        # Configure response headers to suggest a download behavior in user browsers
        headers = {
            "Content-Disposition": f"attachment; filename={report_id}.json"
        }
        return Response(content=report_json, media_type="application/json", headers=headers)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to export report {report_id} as JSON: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not export report as JSON: {str(e)}"
        )

@router.get("/reports/{report_id}/export/csv")
def export_csv(report_id: str):
    """
    Formats report results into a CSV table and exports it as a download.
    
    Generates a table detailing technical dimensions, chatbot outputs,
    human reviewed updates, overall ratings, status, and feedback comments.
    
    Args:
        report_id: The ID of the report to format.
        
    Returns:
        Response: Response with 'text/csv' media type and download configuration.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
        report = file_handler.load_report(report_id)
        
        # Instantiate in-memory string stream to construct CSV data
        output = io.StringIO()
        writer = csv.writer(output)
        
        # Write CSV Headers mapping all metrics and textual feedback columns
        writer.writerow([
            "id", "question", "expected_answer", "chatbot_response",
            "D1_llm", "D2_llm", "D3_llm", "D4_llm", "D5_llm", "D6_llm",
            "D1_human", "D2_human", "D3_human", "D4_human", "D5_human", "D6_human",
            "overall_score", "review_status", "result_status", "reviewer_notes"
        ])
        
        # Iterate over individual evaluation items and write matching CSV cells
        for r in report.results:
            writer.writerow([
                r.id,
                r.question,
                r.expected_answer,
                r.chatbot_response,
                r.llm_scores.D1, r.llm_scores.D2, r.llm_scores.D3, r.llm_scores.D4, r.llm_scores.D5, getattr(r.llm_scores, 'D6', 5),
                r.human_scores.D1 if r.human_scores else "",
                r.human_scores.D2 if r.human_scores else "",
                r.human_scores.D3 if r.human_scores else "",
                r.human_scores.D4 if r.human_scores else "",
                r.human_scores.D5 if r.human_scores else "",
                getattr(r.human_scores, 'D6', "") if r.human_scores else "",
                r.overall_score,
                r.review_status,
                r.result_status,
                r.reviewer_notes or ""
            ])
            
        headers = {
            "Content-Disposition": f"attachment; filename={report_id}.csv"
        }
        return Response(content=output.getvalue(), media_type="text/csv", headers=headers)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to export report {report_id} as CSV: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not export report as CSV: {str(e)}"
        )

@router.get("/reports/{report_id}/export/pdf")
def export_pdf(report_id: str):
    """
    Generates a stylized PDF document of the report and triggers download.
    
    Leverages fpdf2 and matplotlib backend to compile summary layout tables,
    performance profile radar charts, score distribution bar graphs, and an appendix.
    
    Args:
        report_id: Unique identifier key of the target report.
        
    Returns:
        Response: Response containing binary PDF stream data.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
        report = file_handler.load_report(report_id)
        
        # Import dynamically to isolate external PDF build resources
        from app.services import pdf_generator
        pdf_bytes = pdf_generator.generate_pdf_report(report)
        
        headers = {
            "Content-Disposition": f"attachment; filename={report_id}.pdf"
        }
        return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to export report {report_id} as PDF: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not export report as PDF: {str(e)}"
        )

@router.delete("/reports/{report_id}")
def delete_report(report_id: str):
    """
    Removes a report JSON file permanently from the filesystem.
    
    Args:
        report_id: The ID identifier of the report file to delete.
        
    Returns:
        dict: Deletion verification status.
        
    Raises:
        HTTPException: 404 if the file isn't found, or 500 if disk deletion fails.
    """
    try:
        if not file_handler.report_exists(report_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Report {report_id} not found"
            )
        file_handler.delete_report(report_id)
        return {"message": f"Report {report_id} deleted successfully"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Failed to delete report {report_id}: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not delete report: {str(e)}"
        )



