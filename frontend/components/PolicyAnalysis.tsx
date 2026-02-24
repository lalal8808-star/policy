"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

interface PolicyItem {
    id: string;
    title: string;
    content: string;
    date: string;
    dept: string;
    url: string;
}

interface AnalysisResult {
    summary: string;
    changes: string[];
    target_benefits: { target: string; benefit: string }[];
    keywords: string[];
    category: string;
    error?: string;
}

export default function PolicyAnalysis() {
    const [policies, setPolicies] = useState<PolicyItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedPolicy, setSelectedPolicy] = useState<PolicyItem | null>(null);
    const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
    const [analyzing, setAnalyzing] = useState(false);

    // Chat State
    const [chatHistory, setChatHistory] = useState<{ role: 'user' | 'assistant', content: string }[]>([]);
    const [chatInput, setChatInput] = useState("");
    const [chatLoading, setChatLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const analysisRef = useRef<HTMLDivElement>(null); // For PDF capture

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    };

    useEffect(() => {
        scrollToBottom();
    }, [chatHistory, chatLoading]);

    // Search State
    const [searchKeyword, setSearchKeyword] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [selectedDept, setSelectedDept] = useState("전체");

    // Pagination State
    const [page, setPage] = useState(1);
    const [totalItems, setTotalItems] = useState(0);
    const perPage = 10;

    const departments = ["전체", "금융위원회", "중소벤처기업부", "국토교통부", "과학기술정보통신부", "보건복지부", "교육부", "환경부"];
    const years = ["2026", "2025", "2024", "2023"];

    useEffect(() => {
        fetchPolicies(1);
    }, []);

    const handleYearChange = (year: string) => {
        if (!year) return;
        setStartDate(`${year}-01-01`);
        setEndDate(`${year}-12-31`);
    };

    const fetchPolicies = async (pageNo: number = 1) => {
        setLoading(true);
        try {
            // Build query string
            const params = new URLSearchParams();
            params.append("page", pageNo.toString());
            params.append("per_page", perPage.toString());
            if (searchKeyword) params.append("keyword", searchKeyword);
            if (startDate) params.append("start_date", startDate);
            if (endDate) params.append("end_date", endDate);
            if (selectedDept && selectedDept !== "전체") params.append("dept", selectedDept);

            const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
            const res = await fetch(`${apiUrl}/policy/latest?${params.toString()}`);
            const data = await res.json();
            if (data.items) {
                setPolicies(data.items);
                setTotalItems(data.total);
                setPage(pageNo);
            } else {
                setPolicies([]);
                setTotalItems(0);
            }
        } catch (error) {
            console.error("Failed to fetch policies:", error);
            setPolicies([]);
        } finally {
            setLoading(false);
        }
    };

    const handleAnalyze = async (policy: PolicyItem) => {
        setSelectedPolicy(policy);
        setAnalysis(null);
        setAnalyzing(true);
        setChatHistory([]); // Reset chat history
        setChatInput("");

        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });

        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
            const res = await fetch(`${apiUrl}/policy/analyze`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    title: policy.title,
                    content: policy.content, // Using short content/desc for now. 
                    // Ideal: Fetch full content if policy.url is valid, but let's start with what we have.
                    url: policy.url
                }),
            });
            const result = await res.json();
            setAnalysis(result);
        } catch (error) {
            console.error("Analysis failed:", error);
        } finally {
            setAnalyzing(false);
        }
    };

    const handleSendMessage = async () => {
        if (!chatInput.trim() || chatLoading || !selectedPolicy) return;

        const userMessage = chatInput;
        setChatInput("");
        setChatHistory(prev => [...prev, { role: 'user', content: userMessage }]);
        setChatLoading(true);

        try {
            // Build context from policy + analysis
            let context = `제목: ${selectedPolicy.title}\n내용: ${selectedPolicy.content}\n`;
            if (analysis) {
                context += `\n[AI 분석 요약]\n${analysis.summary}\n`;
            }

            const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
            const res = await fetch(`${apiUrl}/policy/ask`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    context: context,
                    question: userMessage
                }),
            });
            const data = await res.json();
            console.log("Chat API Response:", data); // Debug log

            if (data && data.answer) {
                setChatHistory(prev => [...prev, { role: 'assistant', content: data.answer }]);
            } else {
                setChatHistory(prev => [...prev, { role: 'assistant', content: "답변을 불러오지 못했습니다." }]);
            }
        } catch (error) {
            console.error("Chat failed:", error);
            setChatHistory(prev => [...prev, { role: 'assistant', content: "죄송합니다. 오류가 발생했습니다." }]);
        } finally {
            setChatLoading(false);
        }
    };

    const handleDownloadMD = () => {
        if (!selectedPolicy || !analysis) return;

        const content = `
# ${selectedPolicy.title}

**📅 날짜**: ${selectedPolicy.date}
**🏢 소관부처**: ${selectedPolicy.dept}
**🔗 원문**: ${selectedPolicy.url}

## 💡 핵심 요약
${analysis.summary}

## 🔄 달라지는 점
${analysis.changes.map((c, i) => `${i + 1}. ${c}`).join('\n')}

## 🎁 대상 및 혜택
${analysis.target_benefits.map(item => `- **대상**: ${item.target}\n  **혜택**: ${item.benefit}`).join('\n')}

## 🔑 키워드
${analysis.keywords.map(k => `#${k}`).join(' ')}
        `.trim();

        const blob = new Blob([content], { type: 'text/markdown' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedPolicy.title.substring(0, 20)}_분석.md`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleDownloadPDF = async () => {
        if (!analysisRef.current || !selectedPolicy) return;

        try {
            // Force high contrast styles for capture
            const element = analysisRef.current;
            const originalStyle = element.getAttribute("style");

            // Apply temporary print styles to the actual element or clone
            // Cloning is safer to avoid UI flicker, but let's try direct style manipulation quickly
            // Actually, html2canvas has an onclone callback. Let's use that.

            const canvas = await html2canvas(element, {
                scale: 2,
                backgroundColor: "#ffffff", // Force white background
                onclone: (clonedDoc) => {
                    const clonedElement = clonedDoc.querySelector('[data-pdf-target="true"]') as HTMLElement;
                    if (clonedElement) {
                        // Force light mode colors on the clone
                        clonedElement.style.color = "#000000";
                        clonedElement.style.backgroundColor = "#ffffff";

                        // Fix all text colors inside
                        const allElements = clonedElement.querySelectorAll('*');
                        allElements.forEach((el) => {
                            const e = el as HTMLElement;
                            e.style.color = "#000000";
                            // Remove dark background from boxes
                            if (window.getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)') {
                                e.style.backgroundColor = "#ffffff";
                                e.style.borderColor = "#cccccc";
                            }
                        });

                        // Specific fixes for our UI components (Summary box, etc.)
                        // We can target classes if needed, but the brute force removal of dark bgs usually works.
                    }
                }
            });

            const imgData = canvas.toDataURL('image/png');
            const pdf = new jsPDF('p', 'mm', 'a4');
            const imgProps = pdf.getImageProperties(imgData);
            const pdfWidth = pdf.internal.pageSize.getWidth();
            const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;

            pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
            pdf.save(`${selectedPolicy.title.substring(0, 20)}_분석.pdf`);
        } catch (error) {
            console.error("PDF generation failed:", error);
            alert("PDF 생성 중 오류가 발생했습니다.");
        }
    };

    return (
        <div className="flex flex-col md:flex-row h-full gap-6 p-6 overflow-hidden">
            {/* Left: Policy List */}
            <div className="w-full md:w-1/3 flex flex-col gap-4 overflow-y-auto h-full pr-2 sidebar-scrollbar">
                <div className="sticky top-0 bg-gray-50 dark:bg-gray-900 z-10 pb-2">
                    <h2 className="text-xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                        🏛️ 최신 정책 뉴스
                    </h2>

                    {/* Search Filters */}
                    <div className="flex flex-col gap-2 mb-2 p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm">
                        <input
                            type="text"
                            placeholder="정책명, 부처 검색..."
                            className="w-full px-3 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                            value={searchKeyword}
                            onChange={(e) => setSearchKeyword(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && fetchPolicies(1)}
                        />
                        <div className="flex gap-2">
                            <select
                                className="w-1/3 px-2 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23000000%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:12px_12px] bg-no-repeat bg-[right_0.5rem_center]"
                                onChange={(e) => handleYearChange(e.target.value)}
                                defaultValue=""
                            >
                                <option value="" disabled>연도 선택</option>
                                {years.map(year => (
                                    <option key={year} value={year}>{year}년</option>
                                ))}
                            </select>
                            <select
                                className="w-2/3 px-3 py-2 text-sm border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-[url('data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23000000%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E')] bg-[length:12px_12px] bg-no-repeat bg-[right_1rem_center]"
                                value={selectedDept}
                                onChange={(e) => setSelectedDept(e.target.value)}
                            >
                                {departments.map((dept) => (
                                    <option key={dept} value={dept}>
                                        {dept}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex gap-2">
                            <input
                                type="date"
                                className="w-1/2 px-2 py-1.5 text-xs border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                            <input
                                type="date"
                                className="w-1/2 px-2 py-1.5 text-xs border rounded-lg dark:bg-gray-700 dark:border-gray-600 dark:text-white"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                            />
                        </div>
                        <button
                            onClick={() => fetchPolicies(1)}
                            className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg transition-colors"
                        >
                            검색 적용
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="text-center py-10 animate-pulse text-gray-500">정책 정보를 불러오는 중...</div>
                ) : policies.length > 0 ? (
                    policies.map((policy, idx) => (
                        <div
                            key={`${policy.id}-${idx}`}
                            onClick={() => handleAnalyze(policy)}
                            className={`p-4 rounded-xl border cursor-pointer transition-all hover:shadow-md 
                ${selectedPolicy?.id === policy.id
                                    ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20 dark:border-blue-400"
                                    : "border-gray-200 bg-white dark:bg-gray-800 dark:border-gray-700 hover:border-blue-300"
                                }`}
                        >
                            <div className="flex justify-between items-start mb-2">
                                <span className="text-xs font-semibold text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full dark:bg-blue-900 dark:text-blue-300">
                                    {policy.dept}
                                </span>
                                <span className="text-xs text-gray-400">{policy.date}</span>
                            </div>
                            <h3 className="font-bold text-gray-800 dark:text-gray-100 mb-2 line-clamp-2">
                                {policy.title}
                            </h3>
                            <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-2">
                                {policy.content}
                            </p>
                        </div>
                    ))
                ) : (
                    <div className="p-4 text-center text-gray-500 bg-gray-50 dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700">
                        <p className="font-bold mb-1">검색 결과가 없습니다.</p>
                        <p className="text-xs text-gray-400">다른 검색어로 시도해보세요.</p>
                    </div>
                )}

                {/* Pagination */}
                {!loading && policies.length > 0 && (
                    <div className="flex justify-center gap-2 mt-4 pb-4 shrink-0">
                        <button
                            onClick={() => fetchPolicies(page - 1)}
                            disabled={page === 1}
                            className="px-3 py-1 text-sm border rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-700 dark:hover:bg-gray-700 dark:text-gray-300"
                        >
                            이전
                        </button>
                        <span className="px-3 py-1 text-sm text-gray-600 dark:text-gray-400 self-center">
                            {page} / {Math.ceil(totalItems / perPage) || 1}
                        </span>
                        <button
                            onClick={() => fetchPolicies(page + 1)}
                            disabled={page >= Math.ceil(totalItems / perPage)}
                            className="px-3 py-1 text-sm border rounded hover:bg-gray-100 disabled:opacity-50 disabled:cursor-not-allowed dark:border-gray-700 dark:hover:bg-gray-700 dark:text-gray-300"
                        >
                            다음
                        </button>
                    </div>
                )}
            </div>

            {/* Right: Analysis Result */}
            <div className="w-full md:w-2/3 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
                {!selectedPolicy ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400">
                        <svg className="w-16 h-16 mb-4 opacity-30" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <p>왼쪽 목록에서 정책을 선택하면 상세 분석이 표시됩니다.</p>
                    </div>
                ) : (
                    <div className="flex flex-col h-full">
                        {/* Header */}
                        <div className="p-6 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 flex justify-between items-start">
                            <div>
                                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2 leading-tight">
                                    {selectedPolicy.title}
                                </h1>
                                <div className="flex gap-4 text-sm text-gray-500">
                                    <span>📅 {selectedPolicy.date}</span>
                                    <span>🏢 {selectedPolicy.dept}</span>
                                    <a
                                        href={selectedPolicy.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-blue-500 hover:text-blue-600 underline flex items-center gap-1"
                                    >
                                        원문 보기 ↗
                                    </a>
                                </div>
                            </div>

                            {/* Export Buttons */}
                            <div className="flex gap-2">
                                <button
                                    onClick={handleDownloadMD}
                                    className="px-3 py-1.5 text-xs font-medium border border-gray-300 rounded-lg hover:bg-gray-50 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-700 transition-colors flex items-center gap-1"
                                    title="Markdown으로 저장"
                                >
                                    ⬇️ MD
                                </button>
                                <button
                                    onClick={handleDownloadPDF}
                                    className="px-3 py-1.5 text-xs font-medium bg-gray-800 text-white rounded-lg hover:bg-gray-900 dark:bg-gray-600 dark:hover:bg-gray-500 transition-colors flex items-center gap-1"
                                    title="PDF로 저장"
                                >
                                    ⬇️ PDF
                                </button>
                            </div>
                        </div>

                        {/* Analysis Content & Chat */}
                        <div className="flex-1 overflow-y-auto bg-gray-50/30 dark:bg-gray-900/10">
                            <div className="p-6" ref={analysisRef} data-pdf-target="true">
                                {analyzing ? (
                                    <div className="space-y-6 animate-pulse">
                                        <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                                        <div className="h-32 bg-gray-100 rounded-xl"></div>
                                        <div className="space-y-2">
                                            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                                            <div className="h-4 bg-gray-200 rounded w-5/6"></div>
                                        </div>
                                    </div>
                                ) : analysis ? (
                                    <div className="space-y-8 animate-fade-in">
                                        {/* Summary */}
                                        <section>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                                                💡 핵심 요약
                                            </h3>
                                            <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl text-gray-800 dark:text-gray-100 leading-relaxed border border-blue-100 dark:border-blue-800">
                                                {analysis.summary}
                                            </div>
                                        </section>

                                        {/* Changes */}
                                        <section>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                                                🔄 달라지는 점
                                            </h3>
                                            <ul className="space-y-2">
                                                {analysis.changes.map((change, i) => (
                                                    <li key={i} className="flex gap-3 items-start">
                                                        <span className="flex-shrink-0 w-6 h-6 bg-green-100 text-green-600 rounded-full flex items-center justify-center text-xs font-bold dark:bg-green-900 dark:text-green-300">
                                                            {i + 1}
                                                        </span>
                                                        <span className="text-gray-700 dark:text-gray-300 mt-0.5">{change}</span>
                                                    </li>
                                                ))}
                                            </ul>
                                        </section>

                                        {/* Targets & Benefits */}
                                        <section>
                                            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                                                🎁 대상 및 혜택
                                            </h3>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                {analysis.target_benefits.map((item, i) => (
                                                    <div key={i} className="bg-gray-50 dark:bg-gray-700/50 p-4 rounded-xl border border-gray-100 dark:border-gray-600">
                                                        <div className="text-sm font-bold text-gray-500 dark:text-gray-400 mb-1">대상</div>
                                                        <div className="text-gray-900 dark:text-white font-medium mb-3">{item.target}</div>
                                                        <div className="text-sm font-bold text-gray-500 dark:text-gray-400 mb-1">혜택</div>
                                                        <div className="text-blue-600 dark:text-blue-300 font-medium">{item.benefit}</div>
                                                    </div>
                                                ))}
                                            </div>
                                        </section>

                                        {/* Keywords */}
                                        <div className="flex gap-2 flex-wrap pt-4">
                                            {analysis.keywords.map((kw, i) => (
                                                <span key={i} className="px-3 py-1 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-full text-sm">
                                                    #{kw}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center text-red-500">분석에 실패했습니다. 다시 시도해주세요.</div>
                                )}
                            </div>

                            {/* Chat Section */}
                            {analysis && (
                                <div className="px-6 pb-6 mt-4 border-t border-gray-100 dark:border-gray-700 pt-6">
                                    <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                                        🤖 AI 심층 질의
                                    </h3>

                                    <div className="space-y-4 mb-4">
                                        {chatHistory.map((msg, i) => (
                                            <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                                <div className={`max-w-[80%] rounded-xl px-4 py-2 text-sm whitespace-pre-wrap ${msg.role === 'user'
                                                    ? 'bg-blue-600 text-white'
                                                    : 'bg-white border border-gray-200 text-gray-800 dark:bg-gray-700 dark:border-gray-600 dark:text-gray-100'
                                                    }`}>
                                                    {msg.content}
                                                </div>
                                            </div>
                                        ))}
                                        {chatLoading && (
                                            <div className="flex justify-start">
                                                <div className="bg-gray-100 dark:bg-gray-800 rounded-xl px-4 py-2 text-sm text-gray-500 animate-pulse">
                                                    답변을 생성하고 있습니다...
                                                </div>
                                            </div>
                                        )}
                                        <div ref={messagesEndRef} />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Chat Input Area (Sticky Bottom) */}
                        {analysis && (
                            <div className="p-4 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        className="flex-1 px-4 py-2 border rounded-xl dark:bg-gray-700 dark:border-gray-600 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                        placeholder="이 정책에 대해 궁금한 점을 물어보세요..."
                                        value={chatInput}
                                        onChange={(e) => setChatInput(e.target.value)}
                                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                                        disabled={chatLoading}
                                    />
                                    <button
                                        onClick={handleSendMessage}
                                        disabled={chatLoading || !chatInput.trim()}
                                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                                    >
                                        전송
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div >
    );
}
