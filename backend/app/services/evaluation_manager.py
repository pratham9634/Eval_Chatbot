"""
Global task registry for tracking active evaluation runs.

This module provides utility helpers to register, fetch, unregister, and cancel
asynchronous evaluation runner tasks in the FastAPI application event loop.
"""

import asyncio
from typing import Dict

# Global dictionary tracking in-progress evaluation tasks (key: evaluation_id, value: asyncio.Task)
_active_tasks: Dict[str, asyncio.Task] = {}

def register_task(evaluation_id: str, task: asyncio.Task) -> None:
    """
    Registers a newly spawned evaluation background task in the global dictionary.

    Args:
        evaluation_id: Unique UUID string identifier of the evaluation run.
        task: The active asyncio.Task handler processing chatbot calls and grades.
    """
    _active_tasks[evaluation_id] = task

def get_task(evaluation_id: str) -> asyncio.Task | None:
    """
    Retrieves the asyncio.Task instance matching the evaluation ID.

    Args:
        evaluation_id: The UUID of the evaluation run.

    Returns:
        asyncio.Task | None: The task reference if active, otherwise None.
    """
    return _active_tasks.get(evaluation_id)

def cancel_task(evaluation_id: str) -> bool:
    """
    Triggers cancellation on the asyncio.Task linked to the given evaluation_id.

    Args:
        evaluation_id: The target evaluation run to cancel.

    Returns:
        bool: True if the task was registered and cancel() was successfully called,
              False if the task does not exist or has already completed.
    """
    task = _active_tasks.get(evaluation_id)
    if task is None:
        return False
    task.cancel()
    return True

def unregister_task(evaluation_id: str) -> None:
    """
    Removes the evaluation run ID from the global active tasks map.
    Should be called inside a finally block of the background execution worker.

    Args:
        evaluation_id: The UUID string of the evaluation run to clean up.
    """
    _active_tasks.pop(evaluation_id, None)

