import React from "react";
import type { BankData, ProgressSnapshot, QuestionSet, StartQuizOptions } from "../types";
import { subjectShort, subjectTagClass } from "../utils/helpers";

interface Props {
  bank: BankData;
  progress: ProgressSnapshot;
  subjectFilter: string;
  onSubjectFilter: (s: string) => void;
  onStartQuiz: (opts: StartQuizOptions) => void;
  onOpenKnowledge: (setId: string) => void;
}

export const ChaptersView: React.FC<Props> = ({
  bank,
  progress,
  subjectFilter,
  onSubjectFilter,
  onStartQuiz,
  onOpenKnowledge,
}) => {
  const coreBankId = bank.meta.defaultBankId || "kaoyan";
  const coreSets = bank.sets.filter((s) => s.bankId === coreBankId);
  const tabs = [
    { id: "all", label: `全部 (${coreSets.length}套)` },
    ...bank.meta.subjects.filter((s) => s.bankId === coreBankId).map((s) => ({
      id: s.id,
      label: `${s.shortName} (${coreSets.filter((x) => x.subjectId === s.id).length}套)`,
    })),
  ];

  const filtered = coreSets.filter((s) => subjectFilter === "all" || s.subjectId === subjectFilter);
  const chapters = filtered.filter((s) => s.examKind === "chapter");
  const mocks = filtered.filter((s) => s.examKind === "mock");

  const renderCard = (s: QuestionSet) => {
    const done = s.questionIds.filter((id) => progress.records[id]).length;
    const ok = s.questionIds.filter((id) => progress.records[id]?.status === "ok").length;
    const pct = s.questionCount ? Math.round((done / s.questionCount) * 100) : 0;
    return (
      <div key={s.id} className="set-card">
        <div className="set-header">
          <div className="set-title">{s.title}</div>
          <span className={`tag ${subjectTagClass(s.subjectId)}`}>{subjectShort(s.subjectId, bank.meta.subjects)}</span>
        </div>
        {s.scope && (
          <div className="set-scope" title={s.scope}>
            {s.scope}
          </div>
        )}
        <div className="progress-bar">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="subj-metrics">
          <span>进度 {done}/{s.questionCount} ({pct}%)</span>
          <span>已掌握 {ok} 题</span>
        </div>
        <div className="set-footer">
          <button
            className="btn primary sm"
            onClick={() =>
              onStartQuiz({ title: s.title, questionIds: s.questionIds, mode: "practice", returnView: "chapters" })
            }
          >
            开始刷题
          </button>
          <button
            className="btn secondary sm"
            onClick={() =>
              onStartQuiz({ title: s.title, questionIds: s.questionIds, mode: "recite", returnView: "chapters" })
            }
          >
            背题模式
          </button>
          {s.hasKnowledge && (
            <button className="btn outline sm" onClick={() => onOpenKnowledge(s.id)}>
              知识地图
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="tab-bar">
        {tabs.map((t) => (
          <button
            key={t.id}
            className={`tab-pill ${subjectFilter === t.id ? "active" : ""}`}
            onClick={() => onSubjectFilter(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {chapters.length > 0 && (
        <>
          <div className="section-heading">
            <h2>分章 / 单元练习册（{chapters.length} 套）</h2>
            <span className="section-sub">每套均含客观题 + 主观题 + 详细解析与知识地图</span>
          </div>
          <div className="set-grid">{chapters.map(renderCard)}</div>
        </>
      )}

      {mocks.length > 0 && (
        <>
          <div className="section-heading">
            <h2>配套模拟试卷（{mocks.length} 套）</h2>
            <span className="section-sub">也可在「模拟考场」中开启倒计时整卷模考</span>
          </div>
          <div className="set-grid">{mocks.map(renderCard)}</div>
        </>
      )}
    </>
  );
};
