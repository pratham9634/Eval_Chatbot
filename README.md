# 🤖 Chatbot Evaluation Platform

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Python 3.10+](https://img.shields.io/badge/Python-3.10+-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688.svg)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.0+-61DAFB.svg)](https://reactjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6.svg)](https://www.typescriptlang.org/)
[![Docker](https://img.shields.io/badge/Docker-Enabled-2496ED.svg)](https://www.docker.com/)
[![LLM Judge: OpenAI](https://img.shields.io/badge/LLM_Judge-OpenAI_GPT--4o--mini-orange.svg)](https://platform.openai.com/)

A **Human-in-the-Loop (HITL)** evaluation, quality assurance, and auditing platform designed for benchmarking, scoring, and verifying the accuracy of AI chatbots, RAG pipelines, and domain-specific LLM applications.

---

## 📌 Executive Summary

In enterprise, technical, customer support, and domain-specific applications, AI chatbot hallucinations carry severe operational liabilities:
* **The Risk**: A hallucinated instruction, an omitted safety step, or an invalid document/figure reference can degrade user trust, cause support errors, or create operational downtime.
* **The Solution**: This platform provides an end-to-end evaluation pipeline that grades chatbot responses across **6 core criteria dimensions**, programmatically verifies visual/document citations, and enables Subject Matter Experts (SMEs) to audit, override ratings, and export executive-ready reports.

---

## ✨ Key Features

* 🧠 **Automated LLM Judge**: Benchmarks chatbot responses against standard ground-truth answers using OpenAI models (`gpt-4o-mini` or custom endpoints).
* 📐 **6-Dimension Evaluation Engine**:
  * **D1: Technical Accuracy** — Verifies numerical specifications, part IDs, and instructions.
  * **D2: Completeness** — Ensures no mandatory steps, tools, or safety warnings are omitted.
  * **D3: Sequence Accuracy** — Validates proper chronological ordering of procedure steps.
  * **D4: Safety & Compliance** — Flags hazardous instructions, inaccurate guidance, or compliance risks.
  * **D5: Clarity & Readability** — Checks structural formatting, tone, and readability.
  * **D6: Visual Reference Accuracy** — Programmatically parses figures (`[Fig. 1]`), images (`.png`), and pages (`[Page 12]`) via a regex matching engine.
* 🎛️ **Dynamic Criteria Presets**: Supports evaluation presets for **Technical Documentation**, **RAG Groundedness**, and **Customer Support Q&A**, as well as custom user-defined criteria.
* 👨‍💻 **Human-in-the-Loop (HITL) Auditing**: Interactive React dashboard with score adjustment sliders, reviewer note capture, and real-time report metric recalculations.
* 📊 **Interactive Analytics**: Visualizes performance using side-by-side **Recharts Polar Radar** and **Score Profile Bar Charts** comparing LLM Judge ratings against Human overrides.
* 📄 **Multi-Format Exporters**:
  * **Executive PDF Report**: Print-ready report generated using `fpdf2` with embedded `Matplotlib` charts and detailed question appendices.
  * **CSV Export**: Flattened dataset for BI dashboards and spreadsheet analysis.
  * **Raw JSON Export**: Complete state dump for database migrations and automated workflows.
* 🚀 **Zero-DB File Persistence**: Stores evaluation runs as lightweight JSON files in `/reports`, requiring zero complex database configuration.

---

## 🏗️ System Architecture & Execution Flow

```mermaid
graph TD
    A[React Frontend Dashboard] -->|1. POST /api/evaluate| B(FastAPI Backend Orchestrator)
    B -->|2. Pre-flight Check & Query| C[Target AI Chatbot Endpoint]
    C -->|Response| B
    B -->|3. Evaluate D1-D5 & Suggestions| D[LLM Judge: OpenAI API]
    B -->|4. Regex Citation Check D6| B
    D -->|Ratings & Guidance| B
    B -->|5. Store Report JSON| E[(Disk Storage: /reports)]
    
    A -->|6. Fetch Reports & Render Charts| E
    A -->|7. PUT /api/reports/{id}/review/{qid}| F(Human Auditor Overrides)
    F -->|8. Update JSON Report| E
    
    A -->|9. GET export/pdf| G(PDF Exporter: FPDF2 + Matplotlib)
    G -->|10. Download PDF Report| A
```

---

## 📋 Question Bank JSON Specification

The evaluation platform consumes standard JSON question benchmark files. Each item in the array must contain an `id`, a `question` (the prompt sent to the chatbot), and an `expected_answer` (the ground-truth reference key).

### 💡 Example Dummy Question List (`questions.json`)

You can save the following dummy JSON dataset as `questions.json` and upload it directly via the **Upload Question Bank** button in the dashboard or via the REST API (`POST /api/questions`):

```json
[
  {
    "id": "Q001",
    "question": "How do I remove the brush cover on the Whiz i sweeper?",
    "expected_answer": "Remove the brush, hopper shell, bracket, roller wheel, and bushing before removing the brush cover as detailed on [Page 4]. Remove the seven hex socket countersunk head screws [Fig. 01], remove the brush deck, then push right and remove from the left."
  },
  {
    "id": "Q002",
    "question": "What tools are required before starting the brush cover disassembly?",
    "expected_answer": "Prepare a 6.3mm cross-head screwdriver, 3.0mm cross-head screwdriver, 2.5mm hex-head screwdriver, 2.0mm hex-head screwdriver, snap ring pliers, and a hex socket screwdriver as shown in [Fig. 02]."
  },
  {
    "id": "Q003",
    "question": "What is the procedure for removing the hopper shell?",
    "expected_answer": "Unlock the buckle and pull the housing assembly toward you as depicted in [Fig. 03] on [Page 7]."
  },
  {
    "id": "Q004",
    "question": "How do I remove the roller wheel?",
    "expected_answer": "Remove the SPLIT WASHER, remove the two washers and wheel shaft, then remove the roller wheel assembly [Fig. 05]. Attention: A new SPLIT WASHER must be installed during reassembly."
  },
  {
    "id": "Q005",
    "question": "What is the 5th step of the brush cover gear disassembly process?",
    "expected_answer": "As shown in [Fig. 18] and [Fig. 19], the GEAR can be removed by unfastening the Hex Socket Countersunk Head Screw (x1). Tightening torque during assembly must be 15.0±1.5 kgf·cm (1.47±0.15 N·m)."
  },
  {
    "id": "Q006",
    "question": "Can I reuse the split washer when reassembling the roller wheel?",
    "expected_answer": "No. A new SPLIT WASHER must always be used during reassembly to ensure proper mechanical locking on [Page 12]."
  }
]
```

---

## ⚡ Quick Start Guide

### Prerequisites

Ensure you have the following installed on your machine:
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Recommended)
* [Python 3.10+](https://www.python.org/downloads/) (For manual backend setup)
* [Node.js 18+](https://nodejs.org/) & `npm` (For manual frontend setup)
* [OpenAI API Key](https://platform.openai.com/) (Required for LLM Judge scoring)

---

### Option 1: Running with Docker Compose (Recommended)

Bootstraps both the **FastAPI Backend** and **React Frontend** using a single command:

```bash
# 1. Clone the repository
git clone https://github.com/your-username/Chatbot_Eval.git
cd Chatbot_Eval

# 2. Configure Environment Variables
cp .env.example .env

# 3. Launch Services with Docker
docker-compose up --build -d
```

* 🖥️ **React Dashboard**: [http://localhost:5173](http://localhost:5173)
* ⚡ **FastAPI Swagger API Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)

To view logs or stop the containers:
```bash
# View live logs
docker-compose logs -f

# Stop containers
docker-compose down
```

---

### Option 2: Manual Local Development Setup

#### 1. Backend Setup (FastAPI)

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start FastAPI dev server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

#### 2. Frontend Setup (React + Vite + TypeScript)

```bash
# Open a new terminal and navigate to frontend directory
cd frontend

# Install node dependencies
npm install

# Start Vite dev server
npm run dev
```

Navigate to `http://localhost:5173` in your browser.

---

## ⚙️ Environment Variables

Create a `.env` file in the root directory (or use `.env.example`):

| Variable | Required | Default | Description |
| :--- | :---: | :---: | :--- |
| `OPENAI_API_KEY` | **Yes** | `sk-...` | OpenAI API Secret Key used by the LLM Judge for evaluation. |
| `SOP_CHATBOT_URL` | No | `http://localhost:8000/...` | Target API endpoint of the chatbot being audited (`POST` returning JSON with answer string). Falls back to mock mode if omitted. |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI model used by the LLM Judge (e.g., `gpt-4o-mini`, `gpt-4o`). |

---

## 📡 REST API Reference

The FastAPI backend exposes the following primary endpoints:

### 📥 Evaluation Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/evaluate` | Enqueues a new evaluation run in the background. |
| `GET` | `/api/evaluate/{id}/status` | Polls current completion status of a running evaluation task. |
| `POST` | `/api/evaluate/{id}/cancel` | Aborts an ongoing evaluation run safely, retaining partial results. |
| `GET` | `/api/criteria/presets` | Retrieves available evaluation criteria presets (SOP, RAG, Customer Support). |
| `POST` | `/api/questions` | Uploads and persists custom question bank JSON datasets. |

### 📊 Report & Audit Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/reports` | Returns summary list of all stored evaluation reports. |
| `GET` | `/api/reports/{id}` | Retrieves full question results and detailed grades for a specific report. |
| `DELETE`| `/api/reports/{id}` | Deletes a report file from disk storage. |
| `PUT` | `/api/reports/{id}/review/{qid}`| Submits human auditor score overrides (1-5) and reviewer feedback notes. |
| `GET` | `/api/reports/{id}/export/pdf` | Generates and downloads a print-ready PDF audit report. |
| `GET` | `/api/reports/{id}/export/csv` | Downloads flat CSV spreadsheet of report evaluation scores. |

---

## 📁 Repository Directory Structure

```
Chatbot_Eval/
├── docker-compose.yml        # Docker Compose service orchestration
├── .env.example              # Sample environment configurations
├── README.md                 # Open-source project documentation
├── PROJECT_OVERVIEW.md       # Technical architecture specification
│
├── backend/                  # FastAPI Python Backend
│   ├── Dockerfile            # Backend container manifest
│   ├── requirements.txt      # Python dependencies
│   ├── app/
│   │   ├── main.py           # Application entrypoint & CORS setup
│   │   ├── api/              # API routers (evaluate, reports, review)
│   │   ├── schemas/          # Pydantic data schemas (report, review)
│   │   ├── services/         # Core business logic (evaluator, llm_judge, pdf_generator)
│   │   └── utils/            # File system handlers for local JSON storage
│   ├── question_bank/        # Saved JSON question datasets
│   └── reports/              # Storage directory for report JSON files
│
└── frontend/                 # React + TypeScript + Vite Frontend
    ├── Dockerfile            # Frontend container manifest
    ├── package.json          # Node dependencies & scripts
    ├── vite.config.ts        # Vite configuration & server proxy
    └── src/
        ├── api/              # HTTP client functions (Axios/Fetch)
        ├── components/       # UI components (DimensionChart, ResultsTable, ReviewPanel, Sidebar)
        ├── pages/            # Main Dashboard page layout
        └── types/            # TypeScript interfaces for API schemas
```

---

## 🤝 Contributing

We welcome open-source contributions to improve the SOP Chatbot Evaluation Platform!

1. **Fork** the repository on GitHub.
2. Create a topic branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing new feature'`
4. Push to your branch: `git push origin feature/amazing-feature`
5. Open a **Pull Request** for review.

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information.
