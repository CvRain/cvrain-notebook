import React from "react";
import type { BankData, StartQuizOptions } from "../types";
import { shuffle, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  onStartQuiz: (opts: StartQuizOptions) => void;
}

export const MockHubView: React.FC<Props> = ({ bank, onStartQuiz }) => {
  const coreBankId = bank.meta.defaultBankId || "kaoyan";
  const mocks = bank.sets.filter((s) => s.bankId === coreBankId && s.examKind === "mock");

  const pick = (sid: string, type: string, n: number) =>
    shuffle(bank.questions.filter((q) => q.bankId === coreBankId && q.subjectId === sid && q.type === type))
      .slice(0, n)
      .map((q) => q.id);

  return (
    <>
      <div className="hero-banner" style={{ marginBottom: 16 }}>
        <div>
          <h2 className="hero-title">⏱️ 仿真模拟考场</h2>
          <p className="hero-desc">
            考试模式下默认隐藏答案与解析，配备倒计时与答题卡；交卷后自动批改客观题并同步写入 SQLite 错题本。
          </p>
        </div>
        <div className="hero-actions">
          <button
            className="btn primary"
            onClick={() => {
              const ids = [
                ...pick("341-c", "single", 8),
                ...pick("341-c", "fill", 4),
                ...pick("341-c", "code_read", 2),
                ...pick("341-c", "programming", 1),
                ...pick("341-db", "single", 8),
                ...pick("341-db", "judge", 4),
                ...pick("341-db", "short", 2),
                ...pick("341-db", "comprehensive", 1),
                ...pick("341-net", "single", 8),
                ...pick("341-net", "fill", 4),
                ...pick("341-net", "calc", 1),
                ...pick("341-net", "short", 2),
              ];
              onStartQuiz({
                title: "【智能组卷】341 农业知识综合三全真模拟",
                questionIds: ids,
                mode: "exam",
                examMinutes: 180,
                returnView: "mock",
              });
            }}
          >
            🎲 智能组一套 341 整卷
          </button>
          <button
            className="btn warning"
            onClick={() => {
              const ids = [
                ...pick("842", "term", 6),
                ...pick("842", "short", 6),
                ...pick("842", "essay", 2),
              ];
              onStartQuiz({
                title: "【智能组卷】842 信息化概论全真模拟（150分结构）",
                questionIds: ids,
                mode: "exam",
                examMinutes: 180,
                returnView: "mock",
              });
            }}
          >
            🎲 智能组一套 842 整卷
          </button>
        </div>
      </div>

      <div className="section-heading">
        <h2>仓库精选模拟试卷（{mocks.length} 套）</h2>
        <span className="section-sub">严格对标湖南农大 341 / 842 考纲与真题分值结构</span>
      </div>

      <div className="set-grid">
        {mocks.map((s) => {
          const mins = s.subjectId === "842" ? 180 : s.subjectId === "341-mix" ? 120 : 60;
          return (
            <div key={s.id} className="set-card">
              <div className="set-header">
                <div className="set-title">{s.title}</div>
                <span className={`tag ${subjectTagClass(s.subjectId)}`}>{mins} 分钟</span>
              </div>
              <div className="set-scope">
                {s.scope || "综合模拟试卷"} · 共 {s.questionCount} 题
              </div>
              <div className="set-footer">
                <button
                  className="btn primary sm"
                  onClick={() =>
                    onStartQuiz({
                      title: `【模考】${s.title}`,
                      questionIds: s.questionIds,
                      mode: "exam",
                      examMinutes: mins,
                      returnView: "mock",
                    })
                  }
                >
                  ⏱ 开始模考
                </button>
                <button
                  className="btn secondary sm"
                  onClick={() =>
                    onStartQuiz({
                      title: s.title,
                      questionIds: s.questionIds,
                      mode: "practice",
                      returnView: "mock",
                    })
                  }
                >
                  普通刷题
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
