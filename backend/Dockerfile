# Backend Dockerfile for the Chatbot Evaluation Platform.
# Leverages a slim Python base image to build and run the FastAPI server.

# Use official lightweight Python 3.11 image based on Debian slim distribution
FROM python:3.11-slim

# Set the working directory inside the container
WORKDIR /app

# Copy dependency requirements file first to take advantage of Docker layer caching
COPY requirements.txt .

# Install required Python packages without storing cache to keep image size small
RUN pip install --no-cache-dir -r requirements.txt

# Copy the rest of the backend application code
COPY . .

# Ensure the local reports directory exists for PDF and JSON generation output
RUN mkdir -p reports

# Expose FastAPI server on port 8000
EXPOSE 8000

# Execute uvicorn server in reload mode for dynamic host and port binding
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"]

