import React, { useState, useEffect } from "react";
import { Download, Search, RefreshCw, ExternalLink, FileText, ShieldCheck, Activity, Copy, Check } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface ScrapedItem {
  Association: string;
  Category: string;
  Company: string;
  URL: string;
}

export default function App() {
  const [data, setData] = useState<ScrapedItem[]>([]);
  const [selectedIndices, setSelectedIndices] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [scrapeType, setScrapeType] = useState<"settlement" | "quarter">("settlement");
  const [year, setYear] = useState<string>("2026");
  const [quarter, setQuarter] = useState<string>("01");

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/scrape?type=${scrapeType}&year=${year}&quarter=${quarter}`);
      if (!response.ok) throw new Error("Failed to fetch data");
      const result: ScrapedItem[] = await response.json();
      setData(result);
      setSelectedIndices(new Set(result.map((_, i) => i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unknown error occurred");
    } finally {
      setLoading(false);
    }
  };

  const filteredDataWithIndices = data.map((item, index) => ({ item, index })).filter(({ item }) => 
    item.Company.toLowerCase().includes(search.toLowerCase()) ||
    item.Association.toLowerCase().includes(search.toLowerCase()) ||
    item.Category.toLowerCase().includes(search.toLowerCase())
  );

  const filteredData = filteredDataWithIndices.map(d => d.item);

  const downloadTxt = () => {
    const selectedData = data.filter((_, i) => selectedIndices.has(i));
    if (selectedData.length === 0) {
      alert("선택된 항목이 없습니다.");
      return;
    }
    const header = "Association\tCategory\tCompany\tURL\n";
    const rows = selectedData.map(item => `${item.Association}\t${item.Category}\t${item.Company}\t${item.URL}`).join("\n");
    const blob = new Blob([header + rows], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "LossRatio_Download_URLs.txt";
    link.click();
    URL.revokeObjectURL(url);
  };

  const copyUrls = () => {
    const selectedUrls = data.filter((_, i) => selectedIndices.has(i)).map(item => item.URL);
    if (selectedUrls.length === 0) {
      alert("선택된 항목이 없습니다.");
      return;
    }
    const urls = selectedUrls.join("\n");
    navigator.clipboard.writeText(urls).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const toggleSelectAll = () => {
    const visibleIndices = filteredDataWithIndices.map(d => d.index);
    const allVisibleSelected = visibleIndices.every(i => selectedIndices.has(i));
    
    const newSelected = new Set(selectedIndices);
    if (allVisibleSelected) {
      visibleIndices.forEach(i => newSelected.delete(i));
    } else {
      visibleIndices.forEach(i => newSelected.add(i));
    }
    setSelectedIndices(newSelected);
  };

  const toggleSelectByType = (type: 'All' | 'Life' | 'General' | 'Reinsurance') => {
    const reinsuranceCompanies = [
      "코리안리",
      "제네럴재보험",
      "뮌헨재보험",
      "스위스리아시아피티이엘티디 한국지점",
      "SCOR",
      "RGA",
      "하노버재보험",
      "퍼시픽라이프리"
    ];

    const targetIndices = data.map((item, index) => ({ item, index }))
      .filter(({ item }) => {
        if (type === 'All') return true;
        if (type === 'Reinsurance') return reinsuranceCompanies.includes(item.Company);
        return item.Association === type;
      })
      .map(d => d.index);
    
    if (targetIndices.length === 0) return;

    const allTargetSelected = targetIndices.every(i => selectedIndices.has(i));
    const newSelected = new Set(selectedIndices);

    if (allTargetSelected) {
      targetIndices.forEach(i => newSelected.delete(i));
    } else {
      targetIndices.forEach(i => newSelected.add(i));
    }
    setSelectedIndices(newSelected);
  };

  const toggleSelect = (index: number) => {
    const newSelected = new Set(selectedIndices);
    if (newSelected.has(index)) {
      newSelected.delete(index);
    } else {
      newSelected.add(index);
    }
    setSelectedIndices(newSelected);
  };

  const isAllVisibleSelected = filteredDataWithIndices.length > 0 && filteredDataWithIndices.every(d => selectedIndices.has(d.index));
  const isSomeVisibleSelected = filteredDataWithIndices.some(d => selectedIndices.has(d.index)) && !isAllVisibleSelected;

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#1A1A1A] font-sans selection:bg-blue-100">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-200">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">보험사 결산/분반기 공시 URL 추출기</h1>
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider">데이터 인텔리전스 포털</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="relative group">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-500 transition-colors" size={18} />
              <input 
                type="text" 
                placeholder="보험사 검색..." 
                className="pl-10 pr-4 py-2 bg-gray-100 border-transparent border focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 rounded-lg outline-none transition-all w-64 text-sm"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <button 
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 hover:border-blue-500 hover:text-blue-600 rounded-lg transition-all text-sm font-semibold disabled:opacity-50 shadow-sm cursor-pointer"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              {loading ? "추출 중..." : "데이터 추출 시작"}
            </button>
            {data.length > 0 && (
              <>
                <button 
                  onClick={copyUrls}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all text-sm font-semibold shadow-sm border ${
                    copied 
                      ? "bg-emerald-50 border-emerald-200 text-emerald-600" 
                      : "bg-white border-gray-200 hover:border-blue-500 hover:text-blue-600"
                  }`}
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? "복사 완료!" : "전체 URL 복사"}
                </button>
                <button 
                  onClick={downloadTxt}
                  className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white hover:bg-blue-700 rounded-lg transition-all text-sm font-semibold shadow-md shadow-blue-200"
                >
                  <Download size={16} />
                  TXT 내보내기
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-6">
        {/* Scrape Target Options / Settings Board */}
        <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div className="flex flex-col gap-0.5">
            <h2 className="text-sm font-bold text-gray-800">추출 설정</h2>
            <p className="text-xs text-gray-500">수집하고자 하는 공시 유형(연도말 결산 또는 분/반기)과 시점을 선택해 주세요.</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Scrape Type Segment Selector */}
            <div className="flex bg-gray-100 p-1 rounded-lg border border-gray-200 gap-1">
              <button
                type="button"
                onClick={() => setScrapeType("settlement")}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  scrapeType === "settlement"
                    ? "bg-white text-blue-600 shadow-sm border border-gray-200/50"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                연도말 (결산)
              </button>
              <button
                type="button"
                onClick={() => setScrapeType("quarter")}
                className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  scrapeType === "quarter"
                    ? "bg-white text-blue-600 shadow-sm border border-gray-200/50"
                    : "text-gray-500 hover:text-gray-800"
                }`}
              >
                분/반기
              </button>
            </div>

            {/* Year & Quarter Dropdown (Conditionally shown for Quarter/Half-yearly) */}
            {scrapeType === "quarter" && (
              <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-lg border border-gray-200 animate-fade-in">
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className="bg-white border border-gray-200 rounded px-2.5 py-1 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="2026">2026년</option>
                  <option value="2025">2025년</option>
                  <option value="2024">2024년</option>
                  <option value="2023">2023년</option>
                  <option value="2022">2022년</option>
                </select>
                <select
                  value={quarter}
                  onChange={(e) => setQuarter(e.target.value)}
                  className="bg-white border border-gray-200 rounded px-2.5 py-1 text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20 cursor-pointer"
                >
                  <option value="01">1분기 (01)</option>
                  <option value="02">2분기 (02)</option>
                  <option value="03">3분기 (03)</option>
                  <option value="04">4분기 (04)</option>
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <StatCard 
            title="전체 항목" 
            value={data.length} 
            icon={<FileText className="text-blue-600" />} 
            color="bg-blue-50"
            onClick={() => toggleSelectByType('All')}
          />
          <StatCard 
            title="생명보험" 
            value={data.filter(d => d.Association === "Life").length} 
            icon={<Activity className="text-emerald-600" />} 
            color="bg-emerald-50"
            onClick={() => toggleSelectByType('Life')}
          />
          <StatCard 
            title="손해보험" 
            value={data.filter(d => d.Association === "General").length} 
            icon={<ShieldCheck className="text-amber-600" />} 
            color="bg-amber-50"
            onClick={() => toggleSelectByType('General')}
          />
          <StatCard 
            title="재보험" 
            value={data.filter(d => [
              "코리안리", "제네럴재보험", "뮌헨재보험", "스위스리아시아피티이엘티디 한국지점", 
              "SCOR", "RGA", "하노버재보험", "퍼시픽라이프리"
            ].includes(d.Company)).length} 
            icon={<RefreshCw className="text-purple-600" />} 
            color="bg-purple-50"
            onClick={() => toggleSelectByType('Reinsurance')}
          />
        </div>

        {/* Content */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-4">
              <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin" />
              <p className="text-sm text-gray-500 font-medium animate-pulse">협회 공시실에 접속하여 데이터를 파싱하고 있습니다...</p>
            </div>
          ) : error ? (
            <div className="py-12 flex flex-col items-center justify-center text-center px-6">
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-4">
                <ShieldCheck size={32} />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-2">추출 실패</h3>
              <p className="text-gray-500 max-w-md">{error}</p>
              <button onClick={fetchData} className="mt-6 text-blue-600 font-semibold hover:underline">다시 시도</button>
            </div>
          ) : filteredData.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-4 py-2.5 w-12">
                      <input 
                        type="checkbox" 
                        className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        checked={isAllVisibleSelected}
                        ref={el => el && (el.indeterminate = isSomeVisibleSelected)}
                        onChange={toggleSelectAll}
                      />
                    </th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider">협회</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider">구분</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider">보험사명</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider">다운로드 URL</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider">복사</th>
                    <th className="px-4 py-2.5 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">관리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  <AnimatePresence mode="popLayout">
                    {filteredDataWithIndices.map(({ item, index }, idx) => (
                      <motion.tr 
                        key={index}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.01 }}
                        className={`hover:bg-blue-50/30 transition-colors group ${selectedIndices.has(index) ? "bg-blue-50/20" : ""}`}
                      >
                        <td className="px-4 py-1.5">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                            checked={selectedIndices.has(index)}
                            onChange={() => toggleSelect(index)}
                          />
                        </td>
                        <td className="px-4 py-1.5">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                            item.Association === "Life" ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"
                          }`}>
                            {item.Association === "Life" ? "생명보험" : "손해보험"}
                          </span>
                        </td>
                        <td className="px-4 py-1.5 text-sm text-gray-600 font-medium">{item.Category}</td>
                        <td className="px-4 py-1.5 text-sm font-bold text-gray-900">{item.Company}</td>
                        <td className="px-4 py-1.5">
                          <div className="flex items-center gap-2 max-w-xs">
                            <p className="text-xs text-gray-400 truncate font-mono">{item.URL}</p>
                          </div>
                        </td>
                        <td className="px-4 py-1.5">
                          <CopyButton url={item.URL} />
                        </td>
                        <td className="px-4 py-1.5 text-right">
                          <a 
                            href={item.URL} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-semibold text-sm transition-colors"
                          >
                            열기 <ExternalLink size={14} />
                          </a>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-20 flex flex-col items-center justify-center text-center px-6">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                <FileText size={32} className="text-gray-300" />
              </div>
              <h3 className="text-lg font-bold text-gray-900 mb-1">추출된 데이터가 없습니다</h3>
              <p className="text-sm text-gray-500 max-w-md mb-6">"데이터 추출 시작" 버튼을 클릭하여 보험협회 공시실에서 공시 URL을 가져오세요.</p>
              <button 
                onClick={fetchData}
                className="px-6 py-2.5 bg-blue-600 text-white rounded-lg font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-100 text-sm"
              >
                추출 시작하기
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function StatCard({ title, value, icon, color, onClick }: { title: string; value: number; icon: React.ReactNode; color: string; onClick?: () => void }) {
  return (
    <button 
      onClick={onClick}
      className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex items-center gap-4 hover:border-blue-500 hover:shadow-md transition-all text-left w-full group cursor-pointer"
    >
      <div className={`w-10 h-10 ${color} rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform`}>
        {React.cloneElement(icon as React.ReactElement, { size: 20 })}
      </div>
      <div>
        <p className="text-xs text-gray-500 font-medium">{title}</p>
        <p className="text-xl font-bold text-gray-900">{value}</p>
      </div>
    </button>
  );
}

function CopyButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <button
      onClick={handleCopy}
      className={`p-2 rounded-lg transition-all ${
        copied ? "bg-emerald-50 text-emerald-600" : "hover:bg-gray-100 text-gray-400 hover:text-blue-600"
      }`}
      title="Copy URL"
    >
      {copied ? <Check size={16} /> : <Copy size={16} />}
    </button>
  );
}
