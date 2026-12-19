import React from "react";
import type { BankData, ViewName } from "../types";
import { subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  query: string;
  onStartQuiz: (opts: {
    title: string;
    questionIds: string[];
    mode?: "practice" | "recite";
    returnView?: ViewName;
    startIndex?: number;
  }) => void;
}

export const SearchView: React.FC<Props> = ({ bank, query, onStartQuiz }) => {
  const kw = query.trim().toLowerCase();
  const qMatches = bank.questions.filter(
    (q) =>
      q.stemText.toLowerCase().includes(kw) ||
      q.answerPlain.toLowerCase().includes(kw) ||
      q.setTitle.toLowerCase().includes(kw),
  );
  const fcMatches = bank.flashcards.filter(
    (f) => f.term.toLowerCase().includes(kw) || f.defText.toLowerCase().includes(kw),
  );

  return (
    <>
      <div
        className="card"
        style={{
          marginBottom: 14,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          搜索「<b>{query}</b>」：找到 <b>{qMatches.length}</b> 道试题，<b>{fcMatches.length}</b> 条必背术语
        </div>
        {qMatches.length > 0 && (
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn primary sm"
              onClick={() =>
                onStartQuiz({
                  title: `搜索「${query}」刷题`,
                  questionIds: qMatches.slice(0, 50).map((q) => q.id),
                  returnView: "dashboard",
                })
              }
            >
              刷这 {Math.min(qMatches.length, 50)} 道题
            </button>
            <button
              className="btn secondary sm"
              onClick={() =>
                onStartQuiz({
                  title: `搜索「${query}」背题`,
                  questionIds: qMatches.slice(0, 50).map((q) => q.id),
                  mode: "recite",
                  returnView: "dashboard",
                })
              }
            >
              背题模式查看
            </button>
          </div>
        )}
      </div>

      {fcMatches.length > 0 && (
        <>
          <div className="section-heading">
            <h2>匹配的必背术语（{fcMatches.length}）</h2>
          </div>
          <div className="card" style={{ marginBottom: 16 }}>
            <div className="table-wrap">
              <table className="q-table">
                <thead>
                  <tr>
                    <th style={{ width: 170 }}>术语</th>
                    <th>定义</th>
                  </tr>
                </thead>
                <tbody>
                  {fcMatches.slice(0, 20).map((f) => (
                    <tr key={f.id}>
                      <td>
                        <b dangerouslySetInnerHTML={{ __html: f.termHtml }} />
                        <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                          {subjectShort(f.subjectId, bank.meta.subjects)}
                        </div>
                      </td>
                      <td dangerouslySetInnerHTML={{ __html: f.defHtml }} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      <div className="section-heading">
        <h2>匹配的试题（显示前 50 题）</h2>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {qMatches.slice(0, 50).map((q, idx) => (
          <div key={q.id} className="card" style={{ padding: "14px 16px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
              <span className={`tag ${subjectTagClass(q.subjectId)}`}>
                {subjectShort(q.subjectId, bank.meta.subjects)}
              </span>
              <span className="tag">{q.typeLabel}</span>
              <span style={{ fontSize: 12, color: "var(--text-3)" }}>{q.setTitle}</span>
              <button
                className="btn primary sm"
                style={{ marginLeft: "auto" }}
                onClick={() =>
                  onStartQuiz({
                    title: `搜索「${query}」`,
                    questionIds: qMatches.slice(0, 50).map((x) => x.id),
                    returnView: "dashboard",
                    startIndex: idx,
                  })
                }
              >
                做这题
              </button>
            </div>
            <div style={{ fontSize: 14 }}>
              {q.stemText.slice(0, 200)}
              {q.stemText.length > 200 ? "…" : ""}
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
