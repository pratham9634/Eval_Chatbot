"""
Utility file handler managing disk serialization for evaluation reports.

Saves evaluation reports as JSON documents in a dedicated local directory,
handles validations, parses summaries for historical cataloging, and cleans up deleted items.
"""

import json
from pathlib import Path
from typing import List
from app.schemas.report import Report, ReportSummary

# Directory path where report JSON files are persistent
REPORTS_DIR = Path("reports")

def ensure_reports_dir() -> None:
    """
    Ensures that the directory for storing reports exists.
    Creates parent directories recursively if they do not exist.
    """
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)

def save_report(report: Report) -> None:
    """
    Serializes and writes an evaluation report to a JSON file on disk.
    
    Args:
        report: The Report instance to serialize and save.
    """
    ensure_reports_dir()
    filepath = REPORTS_DIR / f"{report.report_id}.json"
    with open(filepath, "w", encoding="utf-8") as f:
        # Pydantic v2 dump to formatted JSON string
        f.write(report.model_dump_json(indent=2))

def load_report(report_id: str) -> Report:
    """
    Loads and validates a report from its JSON file.
    
    Args:
        report_id: The unique ID string of the report to load.
        
    Returns:
        Report: The validated Report object.
        
    Raises:
        FileNotFoundError: If the matching JSON file does not exist on disk.
    """
    filepath = REPORTS_DIR / f"{report_id}.json"
    if not filepath.exists():
        raise FileNotFoundError(f"Report {report_id} not found")
    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)
        # Parse and validate the raw dict representation using Pydantic v2
        return Report.model_validate(data)

def list_reports() -> List[ReportSummary]:
    """
    Globs and reads all saved JSON reports to extract metadata summaries.
    
    Scans the 'reports/' directory, validates report files, and lists
    their summaries. Sorts the list descending by report_id (newest first).
    
    Returns:
        List[ReportSummary]: Deserialized metadata summaries for all valid reports.
    """
    ensure_reports_dir()
    summaries = []
    # Glob for all JSON files inside reports directory
    for filepath in REPORTS_DIR.glob("*.json"):
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                data = json.load(f)
                # Validates only summary metadata fields (e.g. average score, status, pass rate)
                # to optimize load performance instead of reading deep results array.
                summary = ReportSummary.model_validate(data)
                summaries.append(summary)
        except Exception as e:
            # Skip invalid, corrupt, or legacy report files to prevent API crash
            print(f"Error reading report {filepath}: {e}")
    
    # Sort by report_id descending (since report_id format is report_YYYYMMDD_HHMMSS, this orders by date)
    summaries.sort(key=lambda s: s.report_id, reverse=True)
    return summaries

def report_exists(report_id: str) -> bool:
    """
    Verifies if a specific report JSON file exists on disk.
    
    Args:
        report_id: The report ID key.
        
    Returns:
        bool: True if the file exists, False otherwise.
    """
    filepath = REPORTS_DIR / f"{report_id}.json"
    return filepath.exists()

def delete_report(report_id: str) -> None:
    """
    Deletes the JSON file of a report from the filesystem.
    
    Args:
        report_id: The ID of the report file to delete.
        
    Raises:
        FileNotFoundError: If the file does not exist.
    """
    filepath = REPORTS_DIR / f"{report_id}.json"
    if not filepath.exists():
        raise FileNotFoundError(f"Report {report_id} not found")
    filepath.unlink()


