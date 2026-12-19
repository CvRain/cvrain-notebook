import React, { useEffect, useMemo, useState } from "react";
import { api } from "../api";
import type { BankData, MockAttempt, Question, StartQuizOptions } from "../types";
import { formatDuration, subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  qMap: Map<string, Question>;
  focusAttemptId: string | null;
  onStartQuiz: (opts: StartQuizOptions) => void;
  onToast: (message: string) => void;
  onFocusHandled: () => void;
}

function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export const MockReviewView: React.FC<Props> = ({
  bank,
  qMap,
  focusAttemptId,
  onStartQuiz,
  onToast,
  onFocusHandled,
}) => {
  const [bankFilter, setBankFilter] = useState("all");
  const [attempts, setAttempts] = useState<MockAttempt[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(focusAttemptId);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"wrong" | "all">("wrong");

  const loadAttempts = async () => {
    setLoading(true);
    try {
      const rows = await api.getMockAttempts(undefined, 200);
      setAttempts(rows);
      setSelectedId((current) => {
        if (focusAttemptId && rows.some((item) => item.id === focusAttemptId)) return focusAttemptId;
        if (current && rows.some((item) => item.id === current)) return current;
        return rows[0]?.id || null;
      });
      onFocusHandled();
    } catch (error: any) {
      onToast(`加载复盘记录失败：${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttempts();
  }, []);

  useEffect(() => {
    if (focusAttemptId && attempts.some((item) => item.id === focusAttemptId)) {
      setSelectedId(focusAttemptId);
      onFocusHandled();
    }
  }, [focusAttemptId, attempts]);

  const filteredAttempts = useMemo(
    () => attempts.filter((attempt) => bankFilter === "all" || attempt.bankId === bankFilter),
    [attempts, bankFilter],
  );
  const selected = attempts.find((attempt) => attempt.id === selectedId) || filteredAttempts[0] || null;
  const reviewQuestions = selected
    ? selected.qids
        .map((qid) => qMap.get(qid))
        .filter((question): question is Question => !!question)
    : [];
  const wrongQuestions = selected
    ? reviewQuestions.filter((question) => selected.answers[question.id]?.gradedStatus !== "ok")
    : [];
  const visibleQuestions = mode === "wrong" ? wrongQuestions : reviewQuestions;
  const percent = selected?.objectiveCount
    ? Math.round((selected.correctCount / selected.objectiveCount) * 100)
    : 0;

  const selectBankFilter = (nextBankId: string) => {
    setBankFilter(nextBankId);
    const first = attempts.find((attempt) => nextBankId === "all" || attempt.bankId === nextBankId);
    setSelectedId(first?.id || null);
  };

  const startWrongReview = () => {
    if (!selected || !wrongQuestions.length) return;
    onStartQuiz({
      title: `${selected.title} · 错题重练`,
      questionIds: wrongQuestions.map((question) => question.id),
      mode: "exam",
      examMinutes: Math.max(10, Math.ceil(wrongQuestions.length * 1.2)),
      returnView: "reviews",
      bankId: selected.bankId,
    });
  };

  const removeSelected = async () => {
    if (!selected || !confirm("确认删除这条模拟卷复盘记录？")) return;
    try {
      await api.removeMockAttempt(selected.id);
      setAttempts((current) => current.filter((item) => item.id !== selected.id));
      onToast("复盘记录已删除");
    } catch (error: any) {
      onToast(`删除失败：${error.message}`);
    }
  };

  return (
    <>
      <div className="tab-bar">
        <button
          className={`tab-pill ${bankFilter === "all" ? "active" : ""}`}
          onClick={() => selectBankFilter("all")}
        >
          全部题库 ({attempts.length})
        </button>
        {bank.meta.banks.map((item) => {
          const count = attempts.filter((attempt) => attempt.bankId === item.id).length;
          return (
            <button
              key={item.id}
              className={`tab-pill ${bankFilter === item.id ? "active" : ""}`}
              onClick={() => selectBankFilter(item.id)}
            >
              {item.shortName} ({count})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="card empty-state">
          <div className="empty-icon">⏳</div>
          <h3>正在读取模拟卷记录...</h3>
        </div>
      ) : filteredAttempts.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">📋</div>
          <h3>这个题库还没有已交卷的模拟考试</h3>
          <p>在「独立题库」中生成一套模拟卷，交卷后即可在这里查看得分、错题和逐题答案。</p>
        </div>
      ) : (
        <div className="review-layout">
          <aside className="review-list">
            {filteredAttempts.map((attempt) => {
              const bankMeta = bank.meta.banks.find((item) => item.id === attempt.bankId);
              const rate = attempt.objectiveCount
                ? Math.round((attempt.correctCount / attempt.objectiveCount) * 100)
                : 0;
              return (
                <button
                  key={attempt.id}
                  className={`review-list-item ${selected?.id === attempt.id ? "active" : ""}`}
                  onClick={() => setSelectedId(attempt.id)}
                >
                  <div className="review-list-title">{attempt.title}</div>
                  <div className="review-list-meta">
                    <span>{bankMeta?.shortName || attempt.bankId}</span>
                    <span>{rate}% · {formatDuration(attempt.elapsedSec)}</span>
                  </div>
                  <div className="review-list-date">{formatDate(attempt.createdAt)}</div>
                </button>
              );
            })}
          </aside>

          {selected && (
            <section className="review-detail">
              <div className="card review-summary">
                <div className="set-header">
                  <div>
                    <div className="bank-kicker">
                      {bank.meta.banks.find((item) => item.id === selected.bankId)?.name || selected.bankId}
                    </div>
                    <h2 className="review-title">{selected.title}</h2>
                    <div className="review-date">{formatDate(selected.createdAt)}</div>
                  </div>
                  <button className="btn outline sm" onClick={removeSelected}>
                    删除记录
                  </button>
                </div>
                <div className="review-stats">
                  <div>
                    <span>正确率</span>
                    <strong style={{ color: percent >= 60 ? "var(--success)" : "var(--danger)" }}>
                      {percent}%
                    </strong>
                  </div>
                  <div><span>答对</span><strong>{selected.correctCount}/{selected.objectiveCount}</strong></div>
                  <div><span>用时</span><strong>{formatDuration(selected.elapsedSec)}</strong></div>
                  <div><span>限时</span><strong>{formatDuration(selected.durationSec)}</strong></div>
                  <div><span>错题</span><strong>{wrongQuestions.length}</strong></div>
                </div>
                <div className="review-actions">
                  <button className="btn primary" disabled={!wrongQuestions.length} onClick={startWrongReview}>
                    🔁 错题重新组卷
                  </button>
                  <button
                    className="btn secondary"
                    onClick={() =>
                      onStartQuiz({
                        title: `${selected.title} · 整卷重做`,
                        questionIds: selected.qids,
                        mode: "exam",
                        examMinutes: Math.max(10, Math.ceil(selected.durationSec / 60)),
                        returnView: "reviews",
                        bankId: selected.bankId,
                      })
                    }
                  >
                    整卷重做
                  </button>
                  <button className="btn outline" onClick={loadAttempts}>
                    刷新
                  </button>
                </div>
              </div>

              <div className="review-filter">
                <button
                  className={`tab-pill ${mode === "wrong" ? "active" : ""}`}
                  onClick={() => setMode("wrong")}
                >
                  只看错题 ({wrongQuestions.length})
                </button>
                <button
                  className={`tab-pill ${mode === "all" ? "active" : ""}`}
                  onClick={() => setMode("all")}
                >
                  全部作答 ({reviewQuestions.length})
                </button>
              </div>

              {visibleQuestions.length === 0 ? (
                <div className="card empty-state">
                  <div className="empty-icon">🎉</div>
                  <h3>本卷没有错题</h3>
                  <p>可以切换到「全部作答」核对每道题的答案。</p>
                </div>
              ) : (
                <div className="review-question-list">
                  {visibleQuestions.map((question) => {
                    const answer = selected.answers[question.id];
                    const status = answer?.gradedStatus;
                    const userVal = answer?.userVal;
                    return (
                      <article key={question.id} className={`card review-question ${status || ""}`}>
                        <div className="q-meta-bar">
                          <span className="q-number-big">#{question.localNo}</span>
                          <span className={`tag ${subjectTagClass(question.subjectId)}`}>
                            {subjectShort(question.subjectId, bank.meta.subjects)}
                          </span>
                          <span className="tag">{question.typeLabel}</span>
                          <span className={`tag ${status === "ok" ? "green" : "red"}`}>
                            {status === "ok" ? "正确" : status === "fuzzy" ? "模糊" : "错误"}
                          </span>
                          {question.topicTitle && <span className="tag amber">{question.topicTitle}</span>}
                        </div>
                        <div className="q-stem" dangerouslySetInnerHTML={{ __html: question.stemHtml }} />

                        {question.type === "single" && question.options && (
                          <div className="review-options">
                            {question.options.map((option) => {
                              const correct = option.key === question.answerKey;
                              const picked = option.key === userVal;
                              return (
                                <div
                                  key={option.key}
                                  className={`review-option ${correct ? "correct" : picked ? "wrong" : ""}`}
                                >
                                  <b>{option.key}</b>
                                  <span dangerouslySetInnerHTML={{ __html: option.html }} />
                                  {picked && <em>你的选择</em>}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {question.type === "multi" && question.options && (
                          <div className="review-options">
                            {question.options.map((option) => {
                              const correct = Array.isArray(question.answerKey) && question.answerKey.includes(option.key);
                              const picked = Array.isArray(userVal) && userVal.includes(option.key);
                              return (
                                <div
                                  key={option.key}
                                  className={`review-option ${correct ? "correct" : picked ? "wrong" : ""}`}
                                >
                                  <b>{option.key}</b>
                                  <span dangerouslySetInnerHTML={{ __html: option.html }} />
                                  {picked && <em>你的选择</em>}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {question.type === "judge" && (
                          <div className="review-answer-row">
                            <span>你的判断：<b>{userVal === true ? "正确" : userVal === false ? "错误" : "未作答"}</b></span>
                            <span>标准答案：<b>{question.answerKey === true ? "正确" : "错误"}</b></span>
                          </div>
                        )}

                        {(question.type === "fill" || !["single", "multi", "judge"].includes(question.type)) && (
                          <div className="review-answer-row">
                            <span>你的作答：<b>{Array.isArray(userVal) ? userVal.join("；") : userVal ? String(userVal) : (answer?.draft || "未作答")}</b></span>
                          </div>
                        )}

                        <div className="answer-content review-answer">
                          <strong>参考答案</strong>
                          <div dangerouslySetInnerHTML={{ __html: question.answerHtml }} />
                          {question.analysisHtml && (
                            <div className="analysis-section" dangerouslySetInnerHTML={{ __html: question.analysisHtml }} />
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
};
