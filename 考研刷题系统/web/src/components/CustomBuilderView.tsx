import React, { useEffect, useMemo, useState } from "react";
import type { BankData, ProgressSnapshot, StartQuizOptions } from "../types";
import { shuffle } from "../utils/helpers";

interface Props {
  bank: BankData;
  progress: ProgressSnapshot;
  onStartQuiz: (opts: StartQuizOptions) => void;
}

export const CustomBuilderView: React.FC<Props> = ({ bank, progress, onStartQuiz }) => {
  const [bankId, setBankId] = useState(bank.meta.defaultBankId || "kaoyan");
  const [subjects, setSubjects] = useState<string[]>(["341-c", "341-db", "341-net", "842"]);
  const [types, setTypes] = useState<string[]>(["single", "multi", "judge"]);
  const [status, setStatus] = useState<"all" | "unseen" | "wrong" | "bookmarked">("all");
  const [order, setOrder] = useState<"shuffle" | "seq">("shuffle");
  const [limit, setLimit] = useState<number>(20);
  const [keyword, setKeyword] = useState<string>("");

  const bankSubjects = useMemo(
    () => bank.meta.subjects.filter((subject) => subject.bankId === bankId),
    [bank.meta.subjects, bankId],
  );
  const bankQuestions = useMemo(
    () => bank.questions.filter((q) => q.bankId === bankId),
    [bank.questions, bankId],
  );
  const typeEntries = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const question of bankQuestions) {
      counts[question.type] = (counts[question.type] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [bankQuestions]);

  useEffect(() => {
    setSubjects(bankSubjects.map((subject) => subject.id));
  }, [bankId]);

  const matches = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const sSet = new Set(subjects);
    const tSet = new Set(types);
    return bankQuestions.filter((q) => {
      if (q.bankId !== bankId) return false;
      if (!sSet.has(q.subjectId)) return false;
      if (!tSet.has(q.type)) return false;
      if (status === "unseen" && progress.records[q.id]) return false;
      if (status === "wrong" && !progress.wrongBook[q.id]) return false;
      if (status === "bookmarked" && !progress.bookmarks[q.id]) return false;
      if (
        kw &&
        !(
          q.stemText.toLowerCase().includes(kw) ||
          q.setTitle.toLowerCase().includes(kw) ||
          q.answerPlain.toLowerCase().includes(kw)
        )
      ) {
        return false;
      }
      return true;
    });
  }, [bankQuestions, bankId, subjects, types, status, keyword, progress]);

  const toggleArr = (arr: string[], val: string, setter: (v: string[]) => void) => {
    setter(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const launch = (mode: "practice" | "recite") => {
    let pool = order === "shuffle" ? shuffle(matches) : matches;
    if (limit > 0) pool = pool.slice(0, limit);
    onStartQuiz({
      title: `自由组题（${pool.length} 题）`,
      questionIds: pool.map((q) => q.id),
      mode,
      returnView: "custom",
    });
  };

  return (
    <div className="card filter-panel">
      <div className="filter-group">
        <label className="group-lbl">1. 选择题库</label>
        <div className="chip-group">
          {bank.meta.banks.map((item) => (
            <button
              key={item.id}
              className={`chip ${bankId === item.id ? "selected" : ""}`}
              onClick={() => setBankId(item.id)}
            >
              {item.shortName} ({item.totalQuestions})
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label className="group-lbl">2. 选择科目（可多选）</label>
        <div className="chip-group">
          {bankSubjects.map((s) => (
            <button
              key={s.id}
              className={`chip ${subjects.includes(s.id) ? "selected" : ""}`}
              onClick={() => toggleArr(subjects, s.id, setSubjects)}
            >
              {s.shortName} ({bank.meta.bySubject[s.id] || 0})
            </button>
          ))}
          <button
            className="btn outline sm"
            onClick={() => setSubjects(bankSubjects.map((s) => s.id))}
          >
            全选
          </button>
        </div>
      </div>

      <div className="filter-group">
        <label className="group-lbl">3. 选择题型（可多选）</label>
        <div className="chip-group">
          {typeEntries.map(([t, cnt]) => (
            <button
              key={t}
              className={`chip ${types.includes(t) ? "selected" : ""}`}
              onClick={() => toggleArr(types, t, setTypes)}
            >
              {bank.meta.typeLabels[t] || t} ({cnt})
            </button>
          ))}
          <button
            className="btn outline sm"
            onClick={() => setTypes(["single", "multi", "judge", "match", "fill"])}
          >
            仅客观题
          </button>
          <button
            className="btn outline sm"
            onClick={() => setTypes(["term", "code_read", "calc", "short", "programming", "essay", "comprehensive"])}
          >
            仅主观题
          </button>
          <button className="btn outline sm" onClick={() => setTypes(Object.keys(bank.meta.byType))}>
            全选
          </button>
        </div>
      </div>

      <div className="filter-group">
        <label className="group-lbl">4. 题目状态</label>
        <div className="chip-group">
          {(
            [
              ["all", "全部题目"],
              ["unseen", "仅未刷过"],
              ["wrong", "仅错题本"],
              ["bookmarked", "仅已收藏"],
            ] as const
          ).map(([val, lbl]) => (
            <button
              key={val}
              className={`chip ${status === val ? "selected" : ""}`}
              onClick={() => setStatus(val)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label className="group-lbl">5. 题量与出题顺序</label>
        <div className="chip-group">
          <button className={`chip ${order === "shuffle" ? "selected" : ""}`} onClick={() => setOrder("shuffle")}>
            🔀 随机乱序
          </button>
          <button className={`chip ${order === "seq" ? "selected" : ""}`} onClick={() => setOrder("seq")}>
            📋 按章节顺序
          </button>
          <span style={{ width: 12 }} />
          {[10, 20, 30, 50, 0].map((lim) => (
            <button key={lim} className={`chip ${limit === lim ? "selected" : ""}`} onClick={() => setLimit(lim)}>
              {lim === 0 ? "全部" : `${lim} 题`}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <label className="group-lbl">6. 知识点关键词过滤（可选，如：指针、子网、SQL、Hadoop、智慧农业）</label>
        <input
          type="text"
          className="fill-input"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="留空表示不限关键词..."
        />
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 12,
          paddingTop: 10,
          borderTop: "1px solid var(--border)",
        }}
      >
        <div style={{ fontSize: 14.5 }}>
          当前筛选匹配：<b style={{ color: "var(--primary)", fontSize: 18 }}>{matches.length}</b> 道题
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn primary lg" disabled={matches.length === 0} onClick={() => launch("practice")}>
            🚀 开始刷题
          </button>
          <button className="btn secondary lg" disabled={matches.length === 0} onClick={() => launch("recite")}>
            📖 背题模式浏览
          </button>
        </div>
      </div>
    </div>
  );
};
