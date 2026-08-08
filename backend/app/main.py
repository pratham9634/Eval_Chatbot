"""
Entry point for the Chatbot Evaluation Platform backend API server.

This module initializes the FastAPI application instance, configures the logging formats,
registers CORS middleware for secure communication with the React frontend client,
and includes api endpoints categorized under matching route prefixes.
"""

import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import evaluate, reports, review

# Configure global system logging settings to output to StreamHandler (Console/Stdout)
# Logs include timestamp, log severity level, logger name, and messages.
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler()]
)

# Instantiate the core FastAPI application
app = FastAPI(title="Chatbot Evaluation Platform")

# Configure CORS (Cross-Origin Resource Sharing) middleware to allow the local React Dev Server
# (defaulting to http://localhost:5173 or http://127.0.0.1:5173) to securely communicate with the API.
# Allows credentials, and supports wildcard (*) method and header settings.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include sub-routers for evaluation logic, report queries, and reviewer override actions.
# All router handlers are mapped under the '/api' prefix for consistent endpoint scoping.
app.include_router(evaluate.router, prefix="/api", tags=["Evaluation"])
app.include_router(reports.router, prefix="/api", tags=["Reports"])
app.include_router(review.router, prefix="/api", tags=["Review"])


@app.get("/")
def read_root():
    """
    Root status check endpoint.
    
    Provides a simple heartbeat check to verify that the service is running
    and accessible.
    
    Returns:
        dict: A dictionary containing service status and platform name information.
    """
    return {"status": "healthy", "service": "Chatbot Evaluation Platform"}

