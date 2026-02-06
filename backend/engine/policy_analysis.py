import os
from dotenv import load_dotenv
from langchain_google_genai import ChatGoogleGenerativeAI
from typing import Dict, Any, List, Optional
from duckduckgo_search import DDGS
import json

load_dotenv()

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")

class PolicyAnalysisEngine:
    def __init__(self):
        if not GOOGLE_API_KEY:
            raise ValueError("GOOGLE_API_KEY is not set.")
            
        self.llm = ChatGoogleGenerativeAI(
            model="gemini-2.0-flash-lite",
            temperature=0.3, # Low temperature for analytical consistency
            google_api_key=GOOGLE_API_KEY
        )

    async def analyze_policy(self, title: str, content: str, existing_context: str = "") -> Dict[str, Any]:
        """
        Analyze a policy to determine what's new and what changed.
        """
        prompt = f"""
        당신은 대한민국 정부 정책 전문 분석가입니다.
        아래의 새로운 정책 뉴스/보도자료를 분석하여 핵심 내용을 요약하고, 기존과 달라진 점을 식별하십시오.

        [분석할 정책]
        제목: {title}
        내용: {content}

        [분석 요구사항]
        1. **요약 (Summary)**: 정책의 핵심 내용을 3문장 이내로 요약하십시오.
        2. **변경된 점 (Changes)**: 기존 정책이나 상황과 비교하여 무엇이 달라졌는지 구체적으로 설명하십시오. (정보가 부족하면 내용에 기반하여 추론하되, 불확실하면 명시하십시오.)
        3. **대상 및 혜택 (Target & Benefits)**: 누가 어떤 혜택을 받게 되는지 명확히 하십시오.
        4. **키워드 (Keywords)**: 핵심 키워드 3~5개를 추출하십시오.

        출력 형식 (JSON):
        {{
            "summary": "핵심 내용 요약",
            "changes": ["변경점 1", "변경점 2"],
            "target_benefits": [
                {{"target": "대상 그룹", "benefit": "제공되는 혜택"}}
            ],
            "keywords": ["키워드1", "키워드2"],
            "category": "분야 (예: 경제, 복지, 교육 등)"
        }}

        반드시 유효한 JSON 형식으로만 응답하십시오.
        """

        try:
            response = await self.llm.ainvoke(prompt)
            return self._parse_json(response.content)
        except Exception as e:
            print(f"Policy Analysis Error: {e}")
            return {
                "summary": "분석 중 오류가 발생했습니다.",
                "changes": [],
                "target_benefits": [],
                "keywords": [],
                "category": "Unknown",
                "error": str(e)
            }


    async def _extract_search_keywords(self, question: str) -> str:
        """
        Extract simplified search keywords from the user's question using LLM.
        """
        prompt = f"""
        사용자의 질문에서 검색에 필요한 핵심 키워드만 추출하여 나열하십시오.
        불필요한 조사나 어미는 제거하고, 명사 위주로 구성하십시오.
        
        [질문]
        {question}
        
        [예시]
        질문: "청년도약계좌의 가입 조건은 뭐야?" -> "청년도약계좌 가입 조건"
        질문: "2024년 최저임금 얼마야?" -> "2024년 최저임금"
        질문: "이 정책의 신청 기간 알려줘" -> "정책 신청 기간"
        
        키워드:
        """
        try:
            response = await self.llm.ainvoke(prompt)
            return response.content.strip()
        except:
            return question

    async def _search_external(self, query: str) -> str:
        """
        Perform external search using DuckDuckGo with optimized query.
        """
        try:
            with DDGS() as ddgs:
                # Use extracted keywords directly without prefix for better relevance
                print(f"Executing Search: {query}")
                results = list(ddgs.text(query, region='kr-kr', max_results=3))
                if not results:
                    return "외부 검색 결과가 없습니다."
                
                search_summary = "\n".join([f"- {r['title']}: {r['body']}" for r in results])
                return search_summary
        except Exception as e:
            print(f"Search Error: {e}")
            return "외부 검색 중 오류가 발생했습니다."

    async def answer_question(self, context: str, question: str) -> str:
        """
        Answer a user's question. If context is missing, use external search.
        """
        # Step 1: Check if context is sufficient
        check_prompt = f"""
        [정책 내용]
        {context}

        [사용자 질문]
        {question}

        위 정책 내용만으로 사용자 질문에 대한 답변을 찾을 수 있습니까?
        찾을 수 있다면 "YES"라고만 답하고, 없다면 "NO"라고만 답하십시오.
        """
        
        try:
            check_response = await self.llm.ainvoke(check_prompt)
            has_info = "YES" in check_response.content.strip().upper()
        except:
            has_info = False

        if has_info:
            # Answer from context
            prompt = f"""
            당신은 대한민국 정부 정책 전문 상담가입니다.
            아래 제공된 정책 내용(Context)을 바탕으로 사용자의 질문(Question)에 친절하고 정확하게 답변해주십시오.

            [정책 내용]
            {context}

            [사용자 질문]
            {question}

            [답변 가이드라인]
            1. 제공된 정책 내용에 있는 정보만 사용하여 답변하십시오.
            2. 친절하고 이해하기 쉬운 문체를 사용하십시오 (예: ~입니다, ~하여야 합니다).
            """
            response = await self.llm.ainvoke(prompt)
            return response.content
        else:
            # Step 2: External Search
            # Extract keywords first
            keywords = await self._extract_search_keywords(question)
            search_results = await self._search_external(keywords)
            
            prompt = f"""
            당신은 대한민국 정부 정책 전문 상담가입니다.
            사용자의 질문에 대해 제공된 정책 내용에는 관련 정보가 없어 외부 검색을 수행했습니다.
            
            [사용자 질문]
            {question}

            [외부 검색 결과]
            {search_results}

            [답변 가이드라인]
            1. 먼저 "제공된 정책 자료에는 해당 내용이 나와있지 않습니다."라고 명확히 밝히십시오.
            2. 그 후, "하지만 외부 검색 결과에 따르면..."으로 시작하여 검색 결과를 바탕으로 답변해주십시오.
            3. 검색 결과가 불충분하다면 솔직하게 모른다고 답변하십시오.
            """
            response = await self.llm.ainvoke(prompt)
            return response.content

    def _parse_json(self, content: str) -> Dict[str, Any]:
        """
        Robust JSON parsing from LLM output.
        """
        content = content.replace("```json", "").replace("```", "").strip()
        try:
            return json.loads(content)
        except json.JSONDecodeError:
            # Simple fallback or retry logic could go here
            return {
                "summary": content[:200] + "...", 
                "error": "JSON Parsing Failed",
                "raw": content
            }

policy_analysis_engine = PolicyAnalysisEngine()
