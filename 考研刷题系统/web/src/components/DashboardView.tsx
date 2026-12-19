import React from "react";
import type { BankData, ProgressSnapshot, StartQuizOptions, ViewName } from "../types";
import { shuffle, subjectShort, todayKey } from "../utils/helpers";

interface Props {
  bank: BankData;
  progress: ProgressSnapshot;
  onStartQuiz: (opts: StartQuizOptions) => void;
  onNavigate: (v: ViewName) => void;
  onSelectChapterSubject: (subjId: string) => void;
}

export const DashboardView: React.FC<Props> = ({
  bank,
  progress,
  onStartQuiz,
  onNavigate,
  onSelectChapterSubject,
}) => {
  const coreBankId = bank.meta.defaultBankId || "kaoyan";
  const coreQuestions = bank.questions.filter((q) => q.bankId === coreBankId);
  const coreSubjects = bank.meta.subjects.filter((s) => s.bankId === coreBankId);
  const coreQidSet = new Set(coreQuestions.map((q) => q.id));
  const total = coreQuestions.length;
  const recVals = Object.entries(progress.records)
    .filter(([qid]) => coreQidSet.has(qid))
    .map(([, record]) => record);
  const done = recVals.length;
  const okCnt = recVals.filter((r) => r.status === "ok").length;
  const acc = done ? Math.round((okCnt / done) * 100) : 0;
  const wrongCnt = Object.keys(progress.wrongBook).filter((qid) => coreQidSet.has(qid)).length;
  const fcMastered = Object.values(progress.flashcards).filter((v) => v === "mastered").length;
  const todayCnt = progress.daily[todayKey()] || 0;

  return (
    <>
      <div className="hero-banner">
        <div>
          <h1 className="hero-title">湖南农业大学 · 农业工程与信息技术考研刷题库</h1>
          <p className="hero-desc">
            完整收录 341 农业知识综合三（C语言 · 数据库 · 计算机网络）与 842 信息化概论共{" "}
            <b>{total}</b> 题、<b>{bank.meta.totalFlashcards}</b> 张必背术语闪卡与{" "}
            <b>{bank.meta.totalPastExams}</b> 份历年真题；所有记录实时写入本地 SQLite，跨浏览器自动同步。
          </p>
        </div>
        <div className="hero-actions">
          {progress.lastSession && (
            <button
              className="btn primary lg"
              onClick={() =>
                onStartQuiz({
                  title: progress.lastSession!.title,
                  questionIds: progress.lastSession!.qids,
                  mode: progress.lastSession!.mode || "practice",
                  returnView: "dashboard",
                  startIndex: progress.lastSession!.index || 0,
                  bankId: progress.lastSession!.bankId,
                })
              }
            >
              ⚡ 继续上次刷题
            </button>
          )}
          <button
            className={`btn ${progress.lastSession ? "secondary" : "primary"} lg`}
            onClick={() => {
              const pool = coreQuestions.filter((q) => ["single", "multi", "judge", "match"].includes(q.type));
              onStartQuiz({
                title: "全科随机速刷 20 题",
                questionIds: shuffle(pool).slice(0, 20).map((q) => q.id),
                returnView: "dashboard",
              });
            }}
          >
            🎲 随机速刷 20 题
          </button>
          <button className="btn secondary lg" onClick={() => onNavigate("flashcards")}>
            🃏 刷必背术语
          </button>
          {wrongCnt > 0 && (
            <button
              className="btn danger lg"
              onClick={() =>
                onStartQuiz({
                  title: "错题本重刷",
                  questionIds: shuffle(Object.keys(progress.wrongBook)),
                  returnView: "wrong",
                })
              }
            >
              ❌ 消灭错题 ({wrongCnt})
            </button>
          )}
        </div>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">累计已刷题</div>
          <div className="stat-val">
            {done}{" "}
            <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-3)" }}>/ {total}</span>
          </div>
          <div className="stat-hint">覆盖率 {Math.round((done / total) * 100)}%</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">综合掌握率</div>
          <div className="stat-val" style={{ color: "var(--success)" }}>{acc}%</div>
          <div className="stat-hint">已掌握 {okCnt} 题</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">待消灭错题</div>
          <div className="stat-val" style={{ color: "var(--danger)" }}>{wrongCnt}</div>
          <div className="stat-hint">答错或自评模糊自动收录</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">今日刷题</div>
          <div className="stat-val" style={{ color: "var(--warning)" }}>{todayCnt}</div>
          <div className="stat-hint">累计作答 {progress.meta?.totalAttemptLogs ?? done} 次</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">必背术语掌握</div>
          <div className="stat-val" style={{ color: "var(--primary)" }}>
            {fcMastered}{" "}
            <span style={{ fontSize: 14, fontWeight: 500, color: "var(--text-3)" }}>
              / {bank.meta.totalFlashcards}
            </span>
          </div>
          <div className="stat-hint">842 与 341 核心名词</div>
        </div>
      </div>

      <div className="section-heading">
        <h2>四大专业模块进度</h2>
        <span className="section-sub">
          推荐顺序：C语言指针/数组 → 计网网络层/运输层 → 数据库SQL/规范化 → 842 概念与农业应用
        </span>
      </div>

      <div className="subjects-grid">
        {coreSubjects.map((s) => {
          const qs = coreQuestions.filter((q) => q.subjectId === s.id);
          const sDone = qs.filter((q) => progress.records[q.id]).length;
          const sOk = qs.filter((q) => progress.records[q.id]?.status === "ok").length;
          const sWrong = qs.filter((q) => progress.wrongBook[q.id]).length;
          const pct = qs.length ? Math.round((sDone / qs.length) * 100) : 0;
          const sAcc = sDone ? Math.round((sOk / sDone) * 100) : 0;
          return (
            <div
              key={s.id}
              className="subject-card"
              style={{ ["--subj-color" as any]: s.color }}
            >
              <div className="subj-top">
                <div>
                  <div className="subj-course">{s.course}</div>
                  <div className="subj-name">{s.name}</div>
                </div>
                <span className="subj-count">{qs.length} 题</span>
              </div>
              <p className="subj-desc">{s.desc}</p>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${pct}%` }} />
              </div>
              <div className="subj-metrics">
                <span>已刷 {sDone}/{qs.length} ({pct}%)</span>
                <span>正确率 {sAcc}% · 错题 {sWrong}</span>
              </div>
              <div className="subj-actions">
                <button className="btn primary sm" onClick={() => onSelectChapterSubject(s.id)}>
                  分章刷题
                </button>
                <button
                  className="btn secondary sm"
                  onClick={() => {
                    const pool = qs.filter((q) => ["single", "multi", "judge", "match", "fill"].includes(q.type));
                    onStartQuiz({
                      title: `${subjectShort(s.id, bank.meta.subjects)} · 随机 20 题`,
                      questionIds: shuffle(pool).slice(0, 20).map((q) => q.id),
                      returnView: "dashboard",
                    });
                  }}
                >
                  随机20题
                </button>
                {sWrong > 0 && (
                  <button
                    className="btn outline sm"
                    onClick={() =>
                      onStartQuiz({
                        title: `${subjectShort(s.id, bank.meta.subjects)} · 错题重刷`,
                        questionIds: shuffle(qs.filter((q) => progress.wrongBook[q.id]).map((q) => q.id)),
                        returnView: "wrong",
                      })
                    }
                  >
                    刷错题({sWrong})
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="section-heading">
        <h2>快捷专项突破</h2>
      </div>
      <div className="set-grid">
        <div className="set-card">
          <div className="set-header">
            <div className="set-title">🎯 341 客观题高频速刷</div>
            <span className="tag blue">单选 + 多选 + 判断</span>
          </div>
          <div className="set-scope">
            从 C语言、数据库、计算机网络中随机抽取 30 道客观题，即时判分，适合碎片时间提分。
          </div>
          <div className="set-footer">
            <button
              className="btn primary sm"
              onClick={() => {
                const pool = coreQuestions.filter(
                  (q) => q.subjectId.startsWith("341") && ["single", "multi", "judge"].includes(q.type),
                );
                onStartQuiz({
                  title: "341 客观题随机 30 题",
                  questionIds: shuffle(pool).slice(0, 30).map((q) => q.id),
                  returnView: "dashboard",
                });
              }}
            >
              随机 30 题
            </button>
            <button
              className="btn secondary sm"
              onClick={() => {
                const pool = coreQuestions.filter(
                  (q) =>
                    q.subjectId.startsWith("341") &&
                    ["single", "multi", "judge"].includes(q.type) &&
                    !progress.records[q.id],
                );
                onStartQuiz({
                  title: "341 未做客观题（随机 30 题）",
                  questionIds: shuffle(pool).slice(0, 30).map((q) => q.id),
                  returnView: "dashboard",
                });
              }}
            >
              只刷未做客观题
            </button>
          </div>
        </div>

        <div className="set-card">
          <div className="set-header">
            <div className="set-title">📖 842 信息化概论概念强化</div>
            <span className="tag amber">9 单元全覆盖</span>
          </div>
          <div className="set-scope">
            聚焦数据/信息/知识/智慧、云计算、大数据、物联网、AI 与智慧农业等 842 高频概念与辨析题。
          </div>
          <div className="set-footer">
            <button
              className="btn primary sm"
              onClick={() => {
                const pool = coreQuestions.filter(
                  (q) => q.subjectId === "842" && ["single", "multi", "judge", "match"].includes(q.type),
                );
                onStartQuiz({
                  title: "842 客观题随机 30 题",
                  questionIds: shuffle(pool).slice(0, 30).map((q) => q.id),
                  returnView: "dashboard",
                });
              }}
            >
              客观题随机 30 题
            </button>
            <button
              className="btn secondary sm"
              onClick={() => {
                const pool = coreQuestions.filter(
                  (q) => q.subjectId === "842" && ["term", "short", "essay", "comprehensive"].includes(q.type),
                );
                onStartQuiz({
                  title: "842 简答/名词解释/论述 · 背题模式",
                  questionIds: pool.map((q) => q.id),
                  mode: "recite",
                  returnView: "dashboard",
                });
              }}
            >
              简答/论述背题模式
            </button>
          </div>
        </div>

        <div className="set-card">
          <div className="set-header">
            <div className="set-title">💻 代码阅读 · 计算 · SQL 专项</div>
            <span className="tag violet">341 大题提分</span>
          </div>
          <div className="set-scope">
            集中突破 C语言程序阅读与编程、IP子网划分与分片计算、SQL查询与3NF规范化大题。
          </div>
          <div className="set-footer">
            <button
              className="btn primary sm"
              onClick={() => {
                const pool = coreQuestions.filter(
                  (q) =>
                    q.subjectId.startsWith("341") &&
                    ["code_read", "calc", "programming", "comprehensive"].includes(q.type),
                );
                onStartQuiz({
                  title: "341 程序阅读·计算·SQL·综合大题专项",
                  questionIds: pool.map((q) => q.id),
                  returnView: "dashboard",
                });
              }}
            >
              刷 341 大题专项
            </button>
            <button className="btn secondary sm" onClick={() => onNavigate("past")}>
              看历年真题
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
