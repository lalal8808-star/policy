# Policy Analysis Service (DRAFT)

This folder contains the core logic and components for the Policy Analysis Service, extracted from the LawSearch project.

## Extracted Code
- **Backend Logic**:
    - `backend/api/policy_client.py`: Client for interacting with the MCST Policy Briefing API.
    - `backend/engine/policy_analysis.py`: Gemini-powered analysis engine.
- **Frontend Components**:
    - `frontend/components/PolicyAnalysis.tsx`: Main React component for the dashboard.
    - `frontend/app/policy/page.tsx`: Page wrapper.

## How to use this in a new project
1.  Initialize a new project (e.g., FastAPI + Next.js).
2.  Move these files to their respective locations in the new project.
3.  Install dependencies:
    - Backend: `aiohttp`, `langchain-google-genai`
    - Frontend: `framer-motion` (if used), standard React/Next.js deps.
4.  Configure `.env` with `POLICY_API_KEY` and `GOOGLE_API_KEY`.
