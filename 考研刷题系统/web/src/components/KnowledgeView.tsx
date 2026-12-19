import React, { useEffect, useState } from "react";
import type { BankData, QuestionSet, ViewName } from "../types";
import { subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  setMap: Map<string, QuestionSet>;
  focusSetId: string | null;
  onStartQuiz: (opts: { title: string; questionIds: string[]; returnView?: ViewName }) => void;
}

export const KnowledgeView: React.FC<Props> = ({ bank, setMap, focusSetId, onStartQuiz }) => {
  const [subjFilter, setSubjFilter] = useState("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (focusSetId) {
      const target = bank.knowledge.find((k) => k.setId === focusSetId);
      if (target) setSubjFilter(target.subjectId);
      setTimeout(() => {
        document.getElementById(`know-${focusSetId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    }
  }, [focusSetId, bank.knowledge]);

  const kw = search.trim().toLowerCase();
  const list = bank.knowledge.filter((k) => {
    if (subjFilter !== "all" && k.subjectId !== subjFilter) return false;
    if (kw) {
      const hay = `${k.title} ${k.scope} ${k.knowmap.join(" ")} ${k.contrasts.map((c) => c.title).join(" ")}`.toLowerCase();
      return hay.includes(kw);
    }
    return true;
  });

  return (
    <>
      <div className="tab-bar">
        <button className={`tab-pill ${subjFilter === "all" ? "active" : ""}`} onClick={() => setSubjFilter("all")}>
          全部 ({bank.knowledge.length}章)
        </button>
        {bank.meta.subjects.map((s) => {
          const c = bank.knowledge.filter((k) => k.subjectId === s.id).length;
          return (
            <button
              key={s.id}
              className={`tab-pill ${subjFilter === s.id ? "active" : ""}`}
              onClick={() => setSubjFilter(s.id)}
            >
              {s.shortName} ({c}章)
            </button>
          );
        })}
      </div>

      <div style={{ marginBottom: 14 }}>
        <input
          type="text"
          className="fill-input"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="在知识地图与辨析表中搜索关键词（如：TCP、范式、RFID、指针）..."
        />
      </div>

      {list.map((k) => (
        <div key={k.setId} id={`know-${k.setId}`} className="know-card">
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 8,
              marginBottom: 8,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className={`tag ${subjectTagClass(k.subjectId)}`}>
                {subjectShort(k.subjectId, bank.meta.subjects)}
              </span>
              <strong style={{ fontSize: 16 }}>{k.title}</strong>
            </div>
            <button
              className="btn primary sm"
              onClick={() => {
                const s = setMap.get(k.setId);
                if (s) onStartQuiz({ title: s.title, questionIds: s.questionIds, returnView: "knowledge" });
              }}
            >
              去做本章习题 →
            </button>
          </div>

          {k.knowmap.length > 0 && (
            <ul className="know-map-list">
              {k.knowmap.map((line, i) => (
                <li key={i} dangerouslySetInnerHTML={{ __html: line }} />
              ))}
            </ul>
          )}

          {k.contrasts.map((c, ci) => (
            <div key={ci} className="contrast-block">
              <div className="contrast-title">⚖️ 易混概念辨析：{c.title}</div>
              <div className="table-wrap">
                <table className="q-table">
                  <thead>
                    <tr>
                      {c.headers.map((h, hi) => (
                        <th key={hi}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {c.rows.map((r, ri) => (
                      <tr key={ri}>
                        {r.map((cell, cellIdx) => (
                          <td key={cellIdx}>
                            {cellIdx === 0 ? (
                              <b dangerouslySetInnerHTML={{ __html: cell }} />
                            ) : (
                              <span dangerouslySetInnerHTML={{ __html: cell }} />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ))}
    </>
  );
};
