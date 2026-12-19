import React, { useMemo, useState } from "react";
import type { BankData, ProgressSnapshot, StartQuizOptions, ViewName } from "../types";
import { shuffle } from "../utils/helpers";

interface Props {
  bank: BankData;
  progress: ProgressSnapshot;
  onStartQuiz: (opts: StartQuizOptions) => void;
  onNavigate: (view: ViewName) => void;
}

export const QuestionBankView: React.FC<Props> = ({ bank, progress, onStartQuiz, onNavigate }) => {
  const initialBank =
    bank.meta.banks.find((item) => item.standalone)?.id ||
    bank.meta.banks[0]?.id ||
    bank.meta.defaultBankId;
  const [bankId, setBankId] = useState(initialBank);
  const [subjectId, setSubjectId] = useState("all");
  const [moduleId, setModuleId] = useState("all");
  const [types, setTypes] = useState<string[]>(["single", "multi", "judge"]);
  const [questionCount, setQuestionCount] = useState(50);
  const [minutes, setMinutes] = useState(60);

  const selectedBank = bank.meta.banks.find((item) => item.id === bankId) || bank.meta.banks[0];
  const bankSubjects = bank.meta.subjects.filter((subject) => subject.bankId === bankId);
  const bankSets = bank.sets.filter((item) => item.bankId === bankId);
  const bankQuestions = useMemo(
    () => bank.questions.filter((question) => question.bankId === bankId),
    [bank.questions, bankId],
  );
  const typeEntries = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const question of bankQuestions) {
      counts[question.type] = (counts[question.type] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [bankQuestions]);

  const matchedQuestions = useMemo(() => {
    const selectedTypes = new Set(types);
    const selectedSet = moduleId === "all" ? null : bankSets.find((item) => item.id === moduleId);
    const selectedIds = selectedSet ? new Set(selectedSet.questionIds) : null;
    return bankQuestions.filter((question) => {
      if (subjectId !== "all" && question.subjectId !== subjectId) return false;
      if (selectedIds && !selectedIds.has(question.id)) return false;
      return selectedTypes.has(question.type);
    });
  }, [bankQuestions, bankSets, moduleId, subjectId, types]);

  const doneCount = bankQuestions.filter((question) => progress.records[question.id]).length;
  const masteredCount = bankQuestions.filter(
    (question) => progress.records[question.id]?.status === "ok",
  ).length;
  const wrongCount = bankQuestions.filter((question) => progress.wrongBook[question.id]).length;
  const actualCount = Math.min(Math.max(1, questionCount), Math.max(0, matchedQuestions.length));

  const selectBank = (nextBankId: string) => {
    setBankId(nextBankId);
    setSubjectId("all");
    setModuleId("all");
    setTypes(["single", "multi", "judge"]);
  };

  const toggleType = (type: string) => {
    setTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  };

  const startMock = () => {
    if (!matchedQuestions.length) return;
    const picked = shuffle(matchedQuestions).slice(0, actualCount);
    const stamp = new Date().toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    onStartQuiz({
      title: `${selectedBank.shortName} · 模拟卷（${stamp}）`,
      questionIds: picked.map((question) => question.id),
      mode: "exam",
      examMinutes: minutes,
      returnView: "banks",
      bankId,
    });
  };

  const startModulePractice = (setId: string) => {
    const item = bankSets.find((entry) => entry.id === setId);
    if (!item) return;
    onStartQuiz({
      title: `${selectedBank.shortName} · ${item.title}`,
      questionIds: item.questionIds,
      mode: "practice",
      returnView: "banks",
      bankId,
    });
  };

  if (!selectedBank) {
    return (
      <div className="card empty-state">
        <div className="empty-icon">📚</div>
        <h3>尚未配置任何题库</h3>
      </div>
    );
  }

  return (
    <>
      <div className="tab-bar">
        {bank.meta.banks.map((item) => (
          <button
            key={item.id}
            className={`tab-pill ${bankId === item.id ? "active" : ""}`}
            onClick={() => selectBank(item.id)}
          >
            {item.shortName} ({item.totalQuestions} 题)
          </button>
        ))}
      </div>

      <div className="hero-banner bank-hero">
        <div>
          <div className="bank-kicker">{selectedBank.course}</div>
          <h1 className="hero-title">{selectedBank.name}</h1>
          <p className="hero-desc">{selectedBank.description}</p>
          <p className="bank-source">来源：{selectedBank.source}</p>
        </div>
        <div className="hero-actions">
          <button className="btn secondary" onClick={() => onNavigate("reviews")}>
            📋 模考复盘记录
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">题库题量</div>
          <div className="stat-val">{selectedBank.totalQuestions}</div>
          <div className="stat-hint">{selectedBank.totalSets} 个能力模块</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">已练题目</div>
          <div className="stat-val">
            {doneCount}
            <span className="stat-denominator"> / {bankQuestions.length}</span>
          </div>
          <div className="stat-hint">
            覆盖率 {bankQuestions.length ? Math.round((doneCount / bankQuestions.length) * 100) : 0}%
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-label">已掌握</div>
          <div className="stat-val" style={{ color: "var(--success)" }}>{masteredCount}</div>
          <div className="stat-hint">最近一次作答标记为掌握</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">本库错题</div>
          <div className="stat-val" style={{ color: "var(--danger)" }}>{wrongCount}</div>
          <div className="stat-hint">可在错题本中专项重刷</div>
        </div>
      </div>

      <div className="section-heading">
        <h2>🎲 生成模拟卷</h2>
        <span className="section-sub">从当前筛选范围随机抽题，交卷后自动保存得分与逐题作答，可随时复盘</span>
      </div>

      <div className="card mock-builder">
        <div className="filter-group">
          <label className="group-lbl">1. 考试范围</label>
          <div className="chip-group">
            <button
              className={`chip ${subjectId === "all" ? "selected" : ""}`}
              onClick={() => setSubjectId("all")}
            >
              全部科目
            </button>
            {bankSubjects.map((subject) => (
              <button
                key={subject.id}
                className={`chip ${subjectId === subject.id ? "selected" : ""}`}
                onClick={() => setSubjectId(subject.id)}
              >
                {subject.shortName}
              </button>
            ))}
          </div>
          <div className="chip-group" style={{ marginTop: 9 }}>
            <button
              className={`chip ${moduleId === "all" ? "selected" : ""}`}
              onClick={() => setModuleId("all")}
            >
              全部模块
            </button>
            {bankSets.map((item) => (
              <button
                key={item.id}
                className={`chip ${moduleId === item.id ? "selected" : ""}`}
                onClick={() => setModuleId(item.id)}
                title={item.title}
              >
                {item.title} ({item.questionCount})
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <label className="group-lbl">2. 题型</label>
          <div className="chip-group">
            {typeEntries.map(([type, count]) => (
              <button
                key={type}
                className={`chip ${types.includes(type) ? "selected" : ""}`}
                onClick={() => toggleType(type)}
              >
                {bank.meta.typeLabels[type] || type} ({count})
              </button>
            ))}
          </div>
        </div>

        <div className="filter-group">
          <label className="group-lbl">3. 题量与时长</label>
          <div className="chip-group">
            {[20, 50, 100, 200].map((count) => (
              <button
                key={count}
                className={`chip ${questionCount === count ? "selected" : ""}`}
                onClick={() => setQuestionCount(count)}
              >
                {count} 题
              </button>
            ))}
            <label className="inline-field">
              自定义
              <input
                type="number"
                min={1}
                max={Math.max(1, matchedQuestions.length)}
                value={questionCount}
                onChange={(event) => setQuestionCount(Number(event.target.value) || 1)}
              />
              题
            </label>
            <label className="inline-field">
              限时
              <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
                {[20, 30, 45, 60, 90, 120, 180].map((value) => (
                  <option key={value} value={value}>{value} 分钟</option>
                ))}
              </select>
            </label>
          </div>
        </div>

        <div className="mock-builder-footer">
          <div>
            当前可抽题 <b>{matchedQuestions.length}</b> 道，本卷将生成{" "}
            <b>{actualCount}</b> 道，共 <b>{minutes}</b> 分钟
          </div>
          <button
            className="btn primary lg"
            disabled={!matchedQuestions.length || !types.length}
            onClick={startMock}
          >
            ⏱ 开始模拟考试
          </button>
        </div>
      </div>

      <div className="section-heading">
        <h2>能力模块（{bankSets.length}）</h2>
        <span className="section-sub">逐模块查看覆盖率和最近答题进度</span>
      </div>
      <div className="set-grid">
        {bankSets.map((item) => {
          const done = item.questionIds.filter((id) => progress.records[id]).length;
          const pct = item.questionCount ? Math.round((done / item.questionCount) * 100) : 0;
          return (
            <div key={item.id} className="set-card">
              <div className="set-header">
                <div className="set-title">{item.title}</div>
                <span className="tag teal">{item.questionCount} 题</span>
              </div>
              {item.scope && <div className="set-scope">{item.scope}</div>}
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="subj-metrics">
                <span>已练 {done}/{item.questionCount} ({pct}%)</span>
                <span>错题 {item.questionIds.filter((id) => progress.wrongBook[id]).length}</span>
              </div>
              <div className="set-footer">
                <button className="btn primary sm" onClick={() => startModulePractice(item.id)}>
                  模块练习
                </button>
                <button className="btn secondary sm" onClick={() => setModuleId(item.id)}>
                  选为组卷范围
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
};
