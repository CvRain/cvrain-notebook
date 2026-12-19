import React, { useEffect, useMemo, useState } from "react";
import type { BankData, Flashcard, FlashcardStatus, ProgressSnapshot } from "../types";
import { shuffle, subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  progress: ProgressSnapshot;
  onRateFlashcard: (fcId: string, status: FlashcardStatus) => void;
  onToast: (msg: string) => void;
}

export const FlashcardsView: React.FC<Props> = ({ bank, progress, onRateFlashcard, onToast }) => {
  const [subject, setSubject] = useState("all");
  const [status, setStatus] = useState<"all" | "unmastered" | "mastered">("all");
  const [mode, setMode] = useState<"card" | "list">("card");
  const [orderList, setOrderList] = useState<Flashcard[]>(() => bank.flashcards);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const deck = useMemo(() => {
    return orderList.filter((fc) => {
      if (subject !== "all" && fc.subjectId !== subject) return false;
      const st = progress.flashcards[fc.id];
      if (status === "unmastered" && st === "mastered") return false;
      if (status === "mastered" && st !== "mastered") return false;
      return true;
    });
  }, [orderList, subject, status, progress.flashcards]);

  const safeIdx = Math.min(index, Math.max(0, deck.length - 1));
  const cur = deck[safeIdx];
  const masteredCnt = deck.filter((f) => progress.flashcards[f.id] === "mastered").length;

  const rate = (r: FlashcardStatus) => {
    if (!cur) return;
    onRateFlashcard(cur.id, r);
    setFlipped(false);
    if (safeIdx < deck.length - 1) setIndex(safeIdx + 1);
    else onToast("本组闪卡已过完一轮！🎉");
  };

  useEffect(() => {
    if (mode !== "card" || !deck.length) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.code === "Space") {
        e.preventDefault();
        setFlipped((f) => !f);
      } else if (flipped && e.key === "1") rate("forgot");
      else if (flipped && e.key === "2") rate("fuzzy");
      else if (flipped && e.key === "3") rate("mastered");
      else if (e.key === "ArrowLeft" && safeIdx > 0) {
        setIndex(safeIdx - 1);
        setFlipped(false);
      } else if (e.key === "ArrowRight" && safeIdx < deck.length - 1) {
        setIndex(safeIdx + 1);
        setFlipped(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <div className="tab-bar">
        <button
          className={`tab-pill ${subject === "all" ? "active" : ""}`}
          onClick={() => {
            setSubject("all");
            setIndex(0);
            setFlipped(false);
          }}
        >
          全部 ({bank.flashcards.length})
        </button>
        {bank.meta.subjects.map((s) => {
          const c = bank.flashcards.filter((f) => f.subjectId === s.id).length;
          return (
            <button
              key={s.id}
              className={`tab-pill ${subject === s.id ? "active" : ""}`}
              onClick={() => {
                setSubject(s.id);
                setIndex(0);
                setFlipped(false);
              }}
            >
              {s.shortName} ({c})
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 10,
          marginBottom: 14,
        }}
      >
        <div className="chip-group">
          {(
            [
              ["all", "全部术语"],
              ["unmastered", "仅未掌握/需复习"],
              ["mastered", "已掌握"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              className={`chip ${status === v ? "selected" : ""}`}
              onClick={() => {
                setStatus(v);
                setIndex(0);
                setFlipped(false);
              }}
            >
              {l}
            </button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="tag green">
            当前筛选已掌握 {masteredCnt}/{deck.length}
          </span>
          <button
            className="btn secondary sm"
            onClick={() => {
              setOrderList(shuffle(orderList));
              setIndex(0);
              setFlipped(false);
              onToast("已打乱术语顺序");
            }}
          >
            🔀 打乱顺序
          </button>
          <button className="btn outline sm" onClick={() => setMode(mode === "card" ? "list" : "card")}>
            {mode === "card" ? "📋 切换列表速览" : "🃏 切换闪卡背诵"}
          </button>
        </div>
      </div>

      {deck.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">🎉</div>
          <h3>当前筛选下没有术语卡片</h3>
        </div>
      ) : mode === "card" && cur ? (
        <div className="flashcard-stage">
          <div className="flashcard-box" onClick={() => setFlipped(!flipped)}>
            <div className="fc-meta">
              <span className={`tag ${subjectTagClass(cur.subjectId)}`}>
                {subjectShort(cur.subjectId, bank.meta.subjects)}
              </span>
              <span style={{ marginLeft: 6 }}>
                {cur.chapterTitle} · 第 {safeIdx + 1} / {deck.length} 张
              </span>
            </div>
            <div className="fc-term" dangerouslySetInnerHTML={{ __html: cur.termHtml }} />
            {flipped ? (
              <div className="fc-def" dangerouslySetInnerHTML={{ __html: cur.defHtml }} />
            ) : (
              <div className="fc-tap-hint">
                先在脑中回想定义与得分关键词，点击卡片或按 <b>空格键</b> 翻面查看
              </div>
            )}
          </div>

          <div className="fc-actions">
            {!flipped ? (
              <button className="btn primary lg" onClick={() => setFlipped(true)}>
                翻面查看答案（空格）
              </button>
            ) : (
              <>
                <button className="btn danger" onClick={() => rate("forgot")}>
                  1 · 没记住（待重背）
                </button>
                <button className="btn warning" onClick={() => rate("fuzzy")}>
                  2 · 有点模糊
                </button>
                <button className="btn success" onClick={() => rate("mastered")}>
                  3 · 已牢记 ✓
                </button>
              </>
            )}
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 16 }}>
            <button
              className="btn secondary sm"
              disabled={safeIdx === 0}
              onClick={() => {
                setIndex(safeIdx - 1);
                setFlipped(false);
              }}
            >
              ← 上一张
            </button>
            <button
              className="btn secondary sm"
              disabled={safeIdx >= deck.length - 1}
              onClick={() => {
                setIndex(safeIdx + 1);
                setFlipped(false);
              }}
            >
              下一张 →
            </button>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="table-wrap">
            <table className="q-table">
              <thead>
                <tr>
                  <th style={{ width: 170 }}>必背术语</th>
                  <th>核心定义与得分关键词</th>
                  <th style={{ width: 90 }}>状态</th>
                </tr>
              </thead>
              <tbody>
                {deck.map((f) => {
                  const st = progress.flashcards[f.id];
                  return (
                    <tr key={f.id}>
                      <td>
                        <b dangerouslySetInnerHTML={{ __html: f.termHtml }} />
                        <div style={{ fontSize: 11, color: "var(--text-3)" }}>
                          {subjectShort(f.subjectId, bank.meta.subjects)}
                        </div>
                      </td>
                      <td dangerouslySetInnerHTML={{ __html: f.defHtml }} />
                      <td>
                        {st === "mastered" ? (
                          <span className="tag green">已掌握</span>
                        ) : st === "fuzzy" ? (
                          <span className="tag amber">模糊</span>
                        ) : (
                          <span className="tag">待背</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
