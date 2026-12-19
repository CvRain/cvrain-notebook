import React, { useEffect, useRef } from "react";
import type {
  BankData,
  OutcomeStatus,
  ProgressSnapshot,
  Question,
  QuizSession,
  QuizSessionAnswer,
  StartQuizOptions,
} from "../types";
import {
  evaluateObjective,
  formatDuration,
  isObjectiveAuto,
  subjectShort,
  subjectTagClass,
} from "../utils/helpers";
import { highlightCodeBlocks } from "../utils/highlight";

interface Props {
  bank: BankData;
  qMap: Map<string, Question>;
  progress: ProgressSnapshot;
  quiz: QuizSession;
  onUpdateQuiz: (updater: (prev: QuizSession) => QuizSession) => void;
  onRecordAnswer: (qid: string, outcome: OutcomeStatus, mode: string, userAnswer?: unknown) => void;
  onRemoveWrong: (qid: string) => void;
  onToggleBookmark: (qid: string) => void;
  onSaveNote: (qid: string, content: string) => void;
  onSubmitExam: () => void;
  onStartQuiz: (opts: StartQuizOptions) => void;
  onOpenReview: (attemptId: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

const EMPTY_ANS: QuizSessionAnswer = {
  userVal: null,
  revealed: false,
  gradedStatus: null,
  draft: "",
};

export const QuizRunnerView: React.FC<Props> = ({
  bank,
  qMap,
  progress,
  quiz,
  onUpdateQuiz,
  onRecordAnswer,
  onRemoveWrong,
  onToggleBookmark,
  onSaveNote,
  onSubmitExam,
  onStartQuiz,
  onOpenReview,
  onBack,
  onToast,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const qid = quiz.qids[quiz.index];
  const q = qMap.get(qid);
  const sa = quiz.answers[qid] || EMPTY_ANS;

  const isRecite = quiz.mode === "recite";
  const isExamLive = quiz.mode === "exam" && !quiz.examSubmitted;
  const showAnswer = isRecite || sa.revealed || quiz.examSubmitted;

  useEffect(() => {
    highlightCodeBlocks(cardRef.current);
  }, [qid, showAnswer]);

  const patchAns = (patch: Partial<QuizSessionAnswer>) => {
    onUpdateQuiz((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [qid]: { ...(prev.answers[qid] || EMPTY_ANS), ...patch },
      },
    }));
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (!q) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.key === "ArrowLeft" && quiz.index > 0) {
        e.preventDefault();
        onUpdateQuiz((p) => ({ ...p, index: p.index - 1 }));
      } else if (e.key === "ArrowRight" && quiz.index < quiz.qids.length - 1) {
        e.preventDefault();
        onUpdateQuiz((p) => ({ ...p, index: p.index + 1 }));
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        onToggleBookmark(qid);
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!showAnswer && !isExamLive) {
          if (q.type === "multi") {
            const val = sa.userVal;
            if (Array.isArray(val) && val.length > 0) {
              const res = evaluateObjective(q, val);
              patchAns({ revealed: true, gradedStatus: res });
              if (res) onRecordAnswer(qid, res, quiz.mode, val);
            }
          } else if (q.type === "fill" || !isObjectiveAuto(q.type)) {
            patchAns({ revealed: true });
          }
        } else if (quiz.index < quiz.qids.length - 1) {
          onUpdateQuiz((p) => ({ ...p, index: p.index + 1 }));
        }
      } else if (!showAnswer) {
        const kMap: Record<string, string> = { a: "A", b: "B", c: "C", d: "D", "1": "A", "2": "B", "3": "C", "4": "D" };
        const letter = kMap[e.key.toLowerCase()];
        if (letter && q.type === "single") {
          handleSinglePick(letter);
        } else if (letter && q.type === "multi") {
          handleMultiToggle(letter);
        } else if (q.type === "judge") {
          if (e.key.toLowerCase() === "t" || e.key === "1") handleJudgePick(true);
          if (e.key.toLowerCase() === "f" || e.key === "2") handleJudgePick(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (!q) return null;

  const handleSinglePick = (letter: string) => {
    if (showAnswer) return;
    if (!isExamLive) {
      const res = evaluateObjective(q, letter);
      patchAns({ userVal: letter, revealed: true, gradedStatus: res });
      if (res) onRecordAnswer(qid, res, quiz.mode, letter);
    } else {
      patchAns({ userVal: letter });
    }
  };

  const handleMultiToggle = (letter: string) => {
    if (showAnswer) return;
    const set = new Set<string>(Array.isArray(sa.userVal) ? sa.userVal : []);
    if (set.has(letter)) set.delete(letter);
    else set.add(letter);
    patchAns({ userVal: [...set].sort() });
  };

  const handleMultiSubmit = () => {
    const res = evaluateObjective(q, sa.userVal);
    patchAns({ revealed: true, gradedStatus: res });
    if (res) onRecordAnswer(qid, res, quiz.mode, sa.userVal);
  };

  const handleJudgePick = (val: boolean) => {
    if (showAnswer) return;
    if (!isExamLive) {
      const res = evaluateObjective(q, val);
      patchAns({ userVal: val, revealed: true, gradedStatus: res });
      if (res) onRecordAnswer(qid, res, quiz.mode, val);
    } else {
      patchAns({ userVal: val });
    }
  };

  const handleMatchSubmit = () => {
    const res = evaluateObjective(q, sa.userVal || {}) || "err";
    patchAns({ revealed: true, gradedStatus: res });
    onRecordAnswer(qid, res, quiz.mode, sa.userVal || {});
  };

  const handleSelfGrade = (g: OutcomeStatus) => {
    patchAns({ gradedStatus: g });
    onRecordAnswer(qid, g, quiz.mode, sa.draft || sa.userVal);
    onToast(g === "ok" ? "已标记为掌握并同步至 SQLite" : "已收录进错题本");
  };

  const isStarred = !!progress.bookmarks[qid];
  const inWrong = !!progress.wrongBook[qid];
  const userNote = progress.notes[qid] || "";

  // Exam summary
  let objTotal = 0;
  let objOk = 0;
  let subjTotal = 0;
  let subjOk = 0;
  if (quiz.mode === "exam" && quiz.examSubmitted) {
    for (const id of quiz.qids) {
      const qq = qMap.get(id);
      if (!qq) continue;
      const st = quiz.answers[id]?.gradedStatus;
      if (isObjectiveAuto(qq.type)) {
        objTotal++;
        if (st === "ok") objOk++;
      } else {
        subjTotal++;
        if (st === "ok") subjOk++;
      }
    }
  }

  const timerText =
    quiz.mode === "exam" && quiz.countdownSec > 0 && !quiz.examSubmitted
      ? `⏱ 剩余 ${formatDuration(quiz.countdownSec - quiz.elapsedSec)}`
      : `⏱ ${formatDuration(quiz.elapsedSec)}`;

  const pickedMulti = new Set<string>(Array.isArray(sa.userVal) ? sa.userVal : []);
  const keyMulti = new Set<string>(Array.isArray(q.answerKey) ? (q.answerKey as string[]) : []);
  const needSelfGrade = !isObjectiveAuto(q.type) && !isRecite;

  return (
    <>
      <div className="quiz-topbar">
        <div className="quiz-left">
          <button className="btn secondary sm" onClick={onBack}>
            ← 返回
          </button>
          <span className="quiz-session-title">{quiz.title}</span>
          <span className="tag">
            {quiz.index + 1} / {quiz.qids.length}
          </span>
        </div>
        <div className="quiz-controls">
          <span className="timer-pill">{timerText}</span>
          {quiz.mode !== "exam" ? (
            <button
              className={`btn ${isRecite ? "primary" : "outline"} sm`}
              onClick={() => onUpdateQuiz((p) => ({ ...p, mode: p.mode === "recite" ? "practice" : "recite" }))}
            >
              {isRecite ? "📖 背题模式：开" : "✍️ 刷题模式"}
            </button>
          ) : (
            !quiz.examSubmitted && (
              <button
                className="btn danger sm"
                onClick={() => {
                  if (confirm("确认交卷并自动批改客观题？")) onSubmitExam();
                }}
              >
                📤 交卷评分
              </button>
            )
          )}
          <button
            className="btn outline sm"
            onClick={() => onUpdateQuiz((p) => ({ ...p, showSheet: !p.showSheet }))}
          >
            {quiz.showSheet ? "隐藏答题卡" : "答题卡"}
          </button>
        </div>
      </div>

      {quiz.mode === "exam" && quiz.examSubmitted && (
        <div
          className="card"
          style={{
            marginBottom: 14,
            borderLeft: "4px solid var(--primary)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, fontSize: 15.5 }}>
              🏁 模考交卷报告（用时 {formatDuration(quiz.elapsedSec)}）
            </div>
            <div style={{ fontSize: 13.5, color: "var(--text-2)", marginTop: 4 }}>
              客观题自动批改：<b>{objOk} / {objTotal}</b> 题正确
              {objTotal ? `（${Math.round((objOk / objTotal) * 100)}%）` : ""} · 主观题已自评掌握：
              <b>{subjOk} / {subjTotal}</b> 题
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {quiz.attemptId && (
              <button className="btn primary sm" onClick={() => onOpenReview(quiz.attemptId!)}>
                📋 查看本卷复盘
              </button>
            )}
            <button
              className="btn secondary sm"
              onClick={() => {
                const wrongIds = quiz.qids.filter((id) => quiz.answers[id]?.gradedStatus !== "ok");
                if (!wrongIds.length) {
                  onToast("太棒了！本卷全部题目都已掌握！");
                  return;
                }
                onStartQuiz({
                  title: `${quiz.title} · 错题复盘`,
                  questionIds: wrongIds,
                  mode: "recite",
                  returnView: quiz.returnView,
                  bankId: quiz.bankId,
                });
              }}
            >
              只看本题组错题
            </button>
          </div>
        </div>
      )}

      <div className={`quiz-layout ${quiz.showSheet ? "" : "no-sheet"}`}>
        <div className="question-card" ref={cardRef}>
          <div className="q-meta-bar">
            <span className="q-number-big">#{quiz.index + 1}</span>
            <span className={`tag ${subjectTagClass(q.subjectId)}`}>{subjectShort(q.subjectId, bank.meta.subjects)}</span>
            <span className="tag">{q.typeLabel}</span>
            {q.score && <span className="tag amber">{q.score} 分</span>}
            <span
              className="tag"
              style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis" }}
              title={q.setTitle}
            >
              {q.setTitle}
            </span>
            <div className="q-meta-right">
              <button
                className={`btn ${isStarred ? "warning" : "outline"} sm`}
                onClick={() => onToggleBookmark(qid)}
                title="快捷键 S"
              >
                {isStarred ? "⭐ 已收藏" : "☆ 收藏"}
              </button>
            </div>
          </div>

          <div className="q-stem" dangerouslySetInnerHTML={{ __html: q.stemHtml }} />

          {/* Single choice */}
          {q.type === "single" && q.options && (
            <div className="options-list">
              {q.options.map((opt) => {
                let cls = "option-item";
                if (showAnswer) {
                  cls += " locked";
                  if (opt.key === q.answerKey) cls += " correct";
                  else if (sa.userVal === opt.key) cls += " wrong";
                } else if (sa.userVal === opt.key) {
                  cls += " selected";
                }
                return (
                  <button key={opt.key} className={cls} onClick={() => handleSinglePick(opt.key)}>
                    <span className="opt-key">{opt.key}</span>
                    <span className="opt-body" dangerouslySetInnerHTML={{ __html: opt.html }} />
                  </button>
                );
              })}
            </div>
          )}

          {/* Multi choice */}
          {q.type === "multi" && q.options && (
            <>
              <div className="options-list">
                {q.options.map((opt) => {
                  let cls = "option-item";
                  if (showAnswer) {
                    cls += " locked";
                    if (keyMulti.has(opt.key) && pickedMulti.has(opt.key)) cls += " correct";
                    else if (!keyMulti.has(opt.key) && pickedMulti.has(opt.key)) cls += " wrong";
                    else if (keyMulti.has(opt.key) && !pickedMulti.has(opt.key)) cls += " missed";
                  } else if (pickedMulti.has(opt.key)) {
                    cls += " selected";
                  }
                  return (
                    <button key={opt.key} className={cls} onClick={() => handleMultiToggle(opt.key)}>
                      <span className="opt-key">{opt.key}</span>
                      <span className="opt-body" dangerouslySetInnerHTML={{ __html: opt.html }} />
                    </button>
                  );
                })}
              </div>
              {!showAnswer && !isExamLive && (
                <button className="btn primary" disabled={pickedMulti.size === 0} onClick={handleMultiSubmit}>
                  提交多选答案 (Enter)
                </button>
              )}
            </>
          )}

          {/* Judge */}
          {q.type === "judge" && (
            <div className="judge-row">
              {[true, false].map((val) => {
                let cls = "judge-btn";
                if (showAnswer) {
                  cls += " locked";
                  if (q.answerKey === val) cls += " correct";
                  else if (sa.userVal === val) cls += " wrong";
                } else if (sa.userVal === val) {
                  cls += " selected";
                }
                return (
                  <button key={String(val)} className={cls} onClick={() => handleJudgePick(val)}>
                    {val ? "✓ 正确（T）" : "✗ 错误（F）"}
                  </button>
                );
              })}
            </div>
          )}

          {/* Match */}
          {q.type === "match" && q.matchData && (
            <>
              <div className="match-grid">
                <div>
                  <div className="match-col-title">A 栏（请为每项选择对应字母）</div>
                  {q.matchData.left.map((item) => {
                    const userMap = sa.userVal && typeof sa.userVal === "object" ? sa.userVal : {};
                    const keyMap = (q.answerKey as Record<string, string>) || {};
                    const chosen = userMap[item.num] || "";
                    let rowCls = "match-left-row";
                    if (showAnswer) rowCls += chosen === keyMap[item.num] ? " correct" : " wrong";
                    return (
                      <div key={item.num} className={rowCls}>
                        <span>
                          <b>（{item.num}）</b>
                          <span dangerouslySetInnerHTML={{ __html: item.html }} />
                        </span>
                        <select
                          className="match-select"
                          value={chosen}
                          disabled={showAnswer}
                          onChange={(e) => {
                            const next = { ...userMap, [item.num]: e.target.value };
                            patchAns({ userVal: next });
                          }}
                        >
                          <option value="">选字母</option>
                          {q.matchData!.right.map((r) => (
                            <option key={r.key} value={r.key}>
                              {r.key}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
                <div>
                  <div className="match-col-title">B 栏选项</div>
                  {q.matchData.right.map((r) => (
                    <div key={r.key} className="match-right-item">
                      <b>{r.key}.</b> <span dangerouslySetInnerHTML={{ __html: r.html }} />
                    </div>
                  ))}
                </div>
              </div>
              {!showAnswer && !isExamLive && (
                <button className="btn primary" onClick={handleMatchSubmit}>
                  提交配对答案
                </button>
              )}
            </>
          )}

          {/* Fill */}
          {q.type === "fill" && (
            <>
              <div className="fill-inputs">
                {Array.from({ length: Math.max(1, q.blankCount || q.blanks?.length || 1) }, (_, i) => {
                  const vals: string[] = Array.isArray(sa.userVal) ? sa.userVal : [];
                  return (
                    <div key={i} className="fill-row">
                      <span className="fill-lbl">第 {i + 1} 空</span>
                      <input
                        className="fill-input"
                        value={vals[i] || ""}
                        onChange={(e) => {
                          const next = vals.slice();
                          next[i] = e.target.value;
                          patchAns({ userVal: next });
                        }}
                        placeholder="输入答案（可直接按核对答案查看标准表述）"
                      />
                    </div>
                  );
                })}
              </div>
              {!showAnswer && !isExamLive && (
                <button className="btn primary" onClick={() => patchAns({ revealed: true })}>
                  核对参考答案 (Enter)
                </button>
              )}
            </>
          )}

          {/* Subjective */}
          {!isObjectiveAuto(q.type) && q.type !== "fill" && (
            <>
              <textarea
                className="scratchpad"
                value={sa.draft}
                onChange={(e) => patchAns({ draft: e.target.value })}
                placeholder="在此默写要点、演算步骤或代码草稿（可选，留空也可直接查看参考答案与得分点）..."
              />
              {!showAnswer && !isExamLive && (
                <button className="btn primary" onClick={() => patchAns({ revealed: true })}>
                  👁️ 显示参考答案与得分点 (Enter)
                </button>
              )}
            </>
          )}

          {/* Answer & Analysis Panel */}
          {showAnswer && (
            <div className="answer-panel">
              <div
                className={`answer-banner ${
                  !isRecite && sa.gradedStatus === "ok"
                    ? "ok"
                    : !isRecite && (sa.gradedStatus === "err" || sa.gradedStatus === "fuzzy")
                      ? "err"
                      : "info"
                }`}
              >
                <span>
                  {!isRecite && sa.gradedStatus === "ok"
                    ? "✅ 回答正确 / 已掌握"
                    : !isRecite && sa.gradedStatus === "err"
                      ? "❌ 回答有误（已自动收录至错题本）"
                      : !isRecite && sa.gradedStatus === "fuzzy"
                        ? "🟡 仍有模糊（已收录至错题本加强复习）"
                        : "📖 参考答案与解析"}
                </span>
                {inWrong && (
                  <button
                    className="btn outline sm"
                    style={{ marginLeft: "auto" }}
                    onClick={() => onRemoveWrong(qid)}
                  >
                    ✓ 已搞懂，移出错题本
                  </button>
                )}
              </div>

              <div className="answer-content">
                <strong>【参考答案】</strong>
                <div style={{ marginTop: 4 }} dangerouslySetInnerHTML={{ __html: q.answerHtml }} />
              </div>

              {q.correctionHtml && (
                <div className="correction-box">
                  <strong>✏️ 正确表述（改正）：</strong>
                  <span dangerouslySetInnerHTML={{ __html: q.correctionHtml }} />
                </div>
              )}

              {q.analysisHtml && (
                <div className="analysis-section">
                  <div className="analysis-title">💡 解析与得分点</div>
                  <div dangerouslySetInnerHTML={{ __html: q.analysisHtml }} />
                </div>
              )}

              {needSelfGrade && (
                <div className="self-grade-bar">
                  <span className="self-grade-lbl">对照参考答案自评：</span>
                  <button
                    className={`btn ${sa.gradedStatus === "ok" ? "success" : "secondary"} sm`}
                    onClick={() => handleSelfGrade("ok")}
                  >
                    ✅ 完全掌握
                  </button>
                  <button
                    className={`btn ${sa.gradedStatus === "fuzzy" ? "warning" : "secondary"} sm`}
                    onClick={() => handleSelfGrade("fuzzy")}
                  >
                    🟡 有点模糊（加错题）
                  </button>
                  <button
                    className={`btn ${sa.gradedStatus === "err" ? "danger" : "secondary"} sm`}
                    onClick={() => handleSelfGrade("err")}
                  >
                    ❌ 不会（加错题）
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Personal Note */}
          <div className="note-box">
            <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text-3)", marginBottom: 6 }}>
              📝 个人记忆笔记（实时保存到 SQLite）
            </div>
            <textarea
              value={userNote}
              onChange={(e) => onSaveNote(qid, e.target.value)}
              placeholder="记录口诀、易错点或教材页码..."
            />
          </div>

          <div className="q-nav-footer">
            <button
              className="btn secondary"
              disabled={quiz.index === 0}
              onClick={() => onUpdateQuiz((p) => ({ ...p, index: p.index - 1 }))}
            >
              ← 上一题
            </button>
            <span className="shortcut-hint">快捷键：A-D 选项 · Enter 核对 · ←/→ 切题 · S 收藏</span>
            <button
              className="btn primary"
              onClick={() => {
                if (quiz.index < quiz.qids.length - 1) {
                  onUpdateQuiz((p) => ({ ...p, index: p.index + 1 }));
                } else if (quiz.mode === "exam" && !quiz.examSubmitted) {
                  if (confirm("已是最后一题，是否立即交卷评分？")) onSubmitExam();
                } else {
                  onToast("🎉 已刷完本组全部题目！");
                  onBack();
                }
              }}
            >
              {quiz.index === quiz.qids.length - 1 ? "完成本组 ✓" : "下一题 →"}
            </button>
          </div>
        </div>

        {quiz.showSheet && (
          <aside className="sheet-card">
            <div className="sheet-title">
              <span>答题卡</span>
              <span style={{ color: "var(--text-3)", fontWeight: 500 }}>
                {quiz.index + 1}/{quiz.qids.length}
              </span>
            </div>
            <div className="sheet-grid">
              {quiz.qids.map((id, idx) => {
                const a = quiz.answers[id];
                let cls = "sheet-cell";
                if (idx === quiz.index) cls += " current";
                if (a?.gradedStatus === "ok") cls += " done-ok";
                else if (a?.gradedStatus === "err") cls += " done-err";
                else if (a?.gradedStatus === "fuzzy") cls += " done-fuzzy";
                else if (a && (a.userVal !== null || (a.draft && a.draft.trim()))) cls += " done-pending";
                if (progress.bookmarks[id]) cls += " starred";
                return (
                  <button
                    key={id}
                    className={cls}
                    onClick={() => onUpdateQuiz((p) => ({ ...p, index: idx }))}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
            <div className="sheet-legend">
              <span>🟩 掌握</span>
              <span>🟥 错题</span>
              <span>🟨 模糊</span>
              <span>★ 收藏</span>
            </div>
          </aside>
        )}
      </div>
    </>
  );
};
