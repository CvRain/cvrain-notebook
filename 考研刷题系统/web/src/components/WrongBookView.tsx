import React, { useState } from "react";
import type { BankData, ProgressSnapshot, Question, StartQuizOptions } from "../types";
import { shuffle, subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  qMap: Map<string, Question>;
  progress: ProgressSnapshot;
  onRemoveWrong: (qid: string) => void;
  onStartQuiz: (opts: StartQuizOptions) => void;
}

export const WrongBookView: React.FC<Props> = ({ bank, qMap, progress, onRemoveWrong, onStartQuiz }) => {
  const [subjFilter, setSubjFilter] = useState("all");
  const allWrong = Object.keys(progress.wrongBook)
    .map((id) => qMap.get(id))
    .filter((q): q is Question => !!q);
  const filtered = allWrong.filter((q) => subjFilter === "all" || q.subjectId === subjFilter);

  return (
    <>
      <div className="tab-bar">
        <button className={`tab-pill ${subjFilter === "all" ? "active" : ""}`} onClick={() => setSubjFilter("all")}>
          全部错题 ({allWrong.length})
        </button>
        {bank.meta.subjects.map((s) => {
          const c = allWrong.filter((q) => q.subjectId === s.id).length;
          return (
            <button
              key={s.id}
              className={`tab-pill ${subjFilter === s.id ? "active" : ""}`}
              onClick={() => setSubjFilter(s.id)}
            >
              {s.shortName} ({c})
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">🎉</div>
          <h3>当前分类暂无错题</h3>
          <p>刷题时答错的客观题、或自评为「模糊/不会」的主观题会自动收录并存入 SQLite。</p>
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
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <div>
              当前共 <b>{filtered.length}</b> 道待消灭错题
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                className="btn primary sm"
                onClick={() =>
                  onStartQuiz({ title: "错题本重刷", questionIds: shuffle(filtered.map((q) => q.id)), returnView: "wrong" })
                }
              >
                🔥 乱序重刷全部 ({filtered.length} 题)
              </button>
              <button
                className="btn secondary sm"
                onClick={() =>
                  onStartQuiz({
                    title: "错题本背题速览",
                    questionIds: filtered.map((q) => q.id),
                    mode: "recite",
                    returnView: "wrong",
                  })
                }
              >
                📖 背题速览错题
              </button>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {filtered.map((q, idx) => {
              const rec = progress.records[q.id];
              return (
                <div key={q.id} className="card" style={{ padding: "14px 16px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
                    <span className={`tag ${subjectTagClass(q.subjectId)}`}>
                      {subjectShort(q.subjectId, bank.meta.subjects)}
                    </span>
                    <span className="tag">{q.typeLabel}</span>
                    <span className="tag red">错 {rec?.wrongCount || 1} 次</span>
                    <span style={{ fontSize: 12, color: "var(--text-3)" }}>{q.setTitle}</span>
                    <div style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                      <button
                        className="btn primary sm"
                        onClick={() =>
                          onStartQuiz({
                            title: "错题本重刷",
                            questionIds: filtered.map((x) => x.id),
                            returnView: "wrong",
                            startIndex: idx,
                          })
                        }
                      >
                        重做
                      </button>
                      <button className="btn outline sm" onClick={() => onRemoveWrong(q.id)}>
                        移出
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: 14 }}>
                    {q.stemText.slice(0, 180)}
                    {q.stemText.length > 180 ? "…" : ""}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
};
