import React, { useMemo, useState } from "react";
import type { BankData } from "../types";

interface Props {
  bank: BankData;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export const PastExamsView: React.FC<Props> = ({ bank }) => {
  const [subjFilter, setSubjFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>(bank.pastExams[0]?.id || "");

  const years = useMemo(() => [...new Set(bank.pastExams.map((p) => p.year))], [bank.pastExams]);

  const filtered = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return bank.pastExams.filter((p) => {
      if (yearFilter !== "all" && p.year !== yearFilter) return false;
      if (subjFilter !== "all" && !p.subject.includes(subjFilter)) return false;
      if (kw && !(p.content.toLowerCase().includes(kw) || p.title.toLowerCase().includes(kw))) return false;
      return true;
    });
  }, [bank.pastExams, yearFilter, subjFilter, search]);

  const activePaper = filtered.find((p) => p.id === selectedId) || filtered[0] || null;

  const renderedHtml = useMemo(() => {
    if (!activePaper) return "";
    let out = escapeHtml(activePaper.content);
    if (search.trim()) {
      const kw = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(
        new RegExp(kw, "gi"),
        (m) => `<mark style="background:var(--warning-soft);color:var(--text);padding:0 2px;border-radius:3px">${m}</mark>`,
      );
    }
    return out;
  }, [activePaper, search]);

  return (
    <>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", marginBottom: 14 }}>
        <div className="chip-group">
          <button className={`chip ${subjFilter === "all" ? "selected" : ""}`} onClick={() => setSubjFilter("all")}>
            全部科目
          </button>
          <button className={`chip ${subjFilter === "341" ? "selected" : ""}`} onClick={() => setSubjFilter("341")}>
            341 农业知识综合三
          </button>
          <button className={`chip ${subjFilter === "842" ? "selected" : ""}`} onClick={() => setSubjFilter("842")}>
            842/823 信息化概论
          </button>
        </div>

        <select className="match-select" value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
          <option value="all">全部年份 ({bank.pastExams.length}份)</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y} 年
            </option>
          ))}
        </select>

        <input
          type="text"
          className="fill-input"
          style={{ maxWidth: 260 }}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="在历年真题中搜考点..."
        />
      </div>

      {!activePaper ? (
        <div className="card empty-state">
          <div className="empty-icon">📜</div>
          <h3>没有匹配的真题文件</h3>
        </div>
      ) : (
        <div className="past-layout">
          <div className="past-list">
            {filtered.map((p) => (
              <button
                key={p.id}
                className={`past-item ${p.id === activePaper.id ? "active" : ""}`}
                onClick={() => setSelectedId(p.id)}
              >
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.title}</div>
                <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                  <span className={`tag ${p.subject.includes("842") ? "amber" : "blue"}`}>{p.subject}</span>
                  {p.isRecall ? <span className="tag">回忆版</span> : <span className="tag green">原题文本</span>}
                </div>
              </button>
            ))}
          </div>

          <div className="past-viewer">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 8,
                paddingBottom: 12,
                marginBottom: 14,
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: 17 }}>{activePaper.title}</h3>
                <div style={{ fontSize: 12, color: "var(--text-3)", marginTop: 2 }}>
                  来源：项目内历年真题提取文本（供核对命题风格与高频考点）
                </div>
              </div>
              <span className={`tag ${activePaper.subject.includes("842") ? "amber" : "blue"}`}>
                {activePaper.subject}
              </span>
            </div>
            <pre className="past-pre" dangerouslySetInnerHTML={{ __html: renderedHtml }} />
          </div>
        </div>
      )}
    </>
  );
};
