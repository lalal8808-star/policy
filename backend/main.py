import sys
import os

# Add current directory to sys.path to ensure module imports work correctly
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from api.policy_client import policy_client
from engine.policy_analysis import policy_analysis_engine

app = FastAPI(title="Policy Analysis Service")

# CORS Setup
origins = [
    "*"
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class AnalyzeRequest(BaseModel):
    title: str
    content: str
    url: Optional[str] = None

@app.get("/")
def read_root():
    return {"message": "Policy Analysis Service API is running"}

@app.get("/policy/latest")
async def get_latest_policies(
    page: int = 1, 
    per_page: int = 10,
    keyword: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    dept: Optional[str] = None
):
    result = await policy_client.get_policy_news(
        page, 
        per_page, 
        keyword or "", 
        start_date or "", 
        end_date or "",
        dept or ""
    )
    return result

@app.post("/policy/analyze")
async def analyze_policy(request: AnalyzeRequest):
    result = await policy_analysis_engine.analyze_policy(
        title=request.title,
        content=request.content
    )
    return result

class ChatRequest(BaseModel):
    context: str
    question: str

@app.post("/policy/ask")
async def ask_policy_question(request: ChatRequest):
    answer = await policy_analysis_engine.answer_question(
        context=request.context,
        question=request.question
    )
    return {"answer": answer}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
