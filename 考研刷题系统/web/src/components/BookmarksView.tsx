import React, { useState } from "react";
import type { BankData, ProgressSnapshot, Question, StartQuizOptions } from "../types";
import { subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  qMap: Map<string, Question>;
  progress: ProgressSnapshot;
  onStartQuiz: (opts: StartQuizOptions) => void;
}

export const BookmarksView: React.FC<Props> = ({ bank, qMap, progress, onStartQuiz }) => {
  const [filter, setFilter] = useState<"all" | "starred" | "notes">("all");
  const bmIds = Object.keys(progress.bookmarks);
  const noteIds = Object.keys(progress.notes);
  const allIds = [...new Set([...bmIds, ...noteIds])];
  const activeIds = filter === "starred" ? bmIds : filter === "notes" ? noteIds : allIds;
  const items = activeIds.map((id) => qMap.get(id)).filter((q): q is Question => !!q);

  return (
    <>
      <div className="tab-bar">
        <button className={`tab-pill ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
          全部 ({allIds.length})
        </button>
        <button className={`tab-pill ${filter === "starred" ? "active" : ""}`} onClick={() => setFilter("starred")}>
          ⭐ 已收藏 ({bmIds.length})
        </button>
        <button className={`tab-pill ${filter === "notes" ? "active" : ""}`} onClick={() => setFilter("notes")}>
          📝 有笔记 ({noteIds.length})
        </button>
      </div>

      {items.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">⭐</div>
          <h3>还没有收藏或笔记</h3>
          <p>刷题时按 <b>S</b> 键可快速收藏高频/易错题，并随时写下自己的记忆口诀。</p>
        </div>
      ) : (
        <>
          <div
            className="card"
            style={{
              marginBottom: 14,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <div>
              共 <b>{items.length}</b> 道题
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                className="btn primary sm"
                onClick={() =>
                  onStartQuiz({ title: "收藏与笔记专项刷题", questionIds: items.map((q) => q.id), returnView: "bookmarks" })
                }
              >
                开始刷这组题
              </button>
              <button
                className="btn secondary sm"
                onClick={() =>
                  onStartQuiz({
                    title: "收藏与笔记背题速览",
                    questionIds: items.map((q) => q.id),
                    mode: "recite",
                    returnView: "bookmarks",
                  })
                }
              >
                背题模式
              </button>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {items.map((q, idx) => (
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
                        title: "收藏与笔记",
                        questionIds: items.map((x) => x.id),
                        mode: "recite",
                        returnView: "bookmarks",
                        startIndex: idx,
                      })
                    }
                  >
                    打开
                  </button>
                </div>
                <div style={{ fontSize: 14 }}>
                  {q.stemText.slice(0, 180)}
                  {q.stemText.length > 180 ? "…" : ""}
                </div>
                {progress.notes[q.id] && (
                  <div className="correction-box" style={{ marginTop: 8 }}>
                    <b>📝 我的笔记：</b>
                    {progress.notes[q.id]}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
};
