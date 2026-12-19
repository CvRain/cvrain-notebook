import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import type {
  BankData,
  FlashcardStatus,
  OutcomeStatus,
  ProgressSnapshot,
  Question,
  QuestionSet,
  QuizSession,
  StartQuizOptions,
  ViewName,
} from "./types";
import { evaluateObjective, isObjectiveAuto, todayKey } from "./utils/helpers";
import { Sidebar } from "./components/Sidebar";
import { DashboardView } from "./components/DashboardView";
import { ChaptersView } from "./components/ChaptersView";
import { CustomBuilderView } from "./components/CustomBuilderView";
import { MockHubView } from "./components/MockHubView";
import { QuizRunnerView } from "./components/QuizRunnerView";
import { WrongBookView } from "./components/WrongBookView";
import { BookmarksView } from "./components/BookmarksView";
import { FlashcardsView } from "./components/FlashcardsView";
import { KnowledgeView } from "./components/KnowledgeView";
import { PastExamsView } from "./components/PastExamsView";
import { SearchView } from "./components/SearchView";
import { SettingsModal } from "./components/SettingsModal";
import { QuestionBankView } from "./components/QuestionBankView";
import { MockReviewView } from "./components/MockReviewView";

const LEGACY_LS_KEY = "hunau_kaoyan_quiz_state_v1";
const LEGACY_MIGRATED_KEY = "hunau_kaoyan_quiz_migrated_v2";
const THEME_KEY = "hunau_kaoyan_quiz_theme";

const EMPTY_PROGRESS: ProgressSnapshot = {
  records: {},
  wrongBook: {},
  bookmarks: {},
  notes: {},
  flashcards: {},
  daily: {},
  lastSession: null,
};

const VIEW_TITLES: Record<ViewName, string> = {
  dashboard: "学习总览",
  banks: "独立题库与智能组卷",
  chapters: "分章刷题",
  custom: "自由组题",
  mock: "模拟考场",
  reviews: "模拟卷复盘",
  wrong: "错题本",
  bookmarks: "收藏与笔记",
  flashcards: "必背术语闪卡",
  knowledge: "知识地图与易混辨析",
  past: "历年真题库（2013–2025）",
  quiz: "刷题中",
  search: "全库搜索",
};

interface LegacyDraft {
  data: Partial<ProgressSnapshot>;
  doneCount: number;
  wrongCount: number;
  bmCount: number;
}

function detectLegacyLocalStorage(): LegacyDraft | null {
  try {
    if (localStorage.getItem(LEGACY_MIGRATED_KEY) === "1") return null;
    const raw = localStorage.getItem(LEGACY_LS_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<ProgressSnapshot>;
    const doneCount = Object.keys(data.records || {}).length;
    const wrongCount = Object.keys(data.wrongBook || {}).length;
    const bmCount = Object.keys(data.bookmarks || {}).length;
    const fcCount = Object.keys(data.flashcards || {}).length;
    if (doneCount + wrongCount + bmCount + fcCount === 0) return null;
    return { data, doneCount, wrongCount, bmCount };
  } catch {
    return null;
  }
}

export default function App() {
  const [bank, setBank] = useState<BankData | null>(null);
  const [progress, setProgress] = useState<ProgressSnapshot>(EMPTY_PROGRESS);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [view, setView] = useState<ViewName>("dashboard");
  const [chapterSubject, setChapterSubject] = useState("all");
  const [focusKnowSetId, setFocusKnowSetId] = useState<string | null>(null);
  const [focusAttemptId, setFocusAttemptId] = useState<string | null>(null);
  const [quiz, setQuiz] = useState<QuizSession | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([]);
  const [legacyDraft, setLegacyDraft] = useState<LegacyDraft | null>(() => detectLegacyLocalStorage());

  const searchInputRef = useRef<HTMLInputElement>(null);
  const noteTimersRef = useRef<Record<string, number>>({});
  const sessionSaveTimerRef = useRef<number | null>(null);
  const examSubmittingRef = useRef(false);

  const toast = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  // Theme initialization
  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY) || "light";
    document.documentElement.setAttribute("data-theme", saved);
  }, []);

  const toggleTheme = () => {
    const cur = document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
    const next = cur === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem(THEME_KEY, next);
  };

  // Load bank & SQLite progress on boot
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [bankRes, progRes] = await Promise.all([api.getBank(), api.getProgress()]);
        if (cancelled) return;
        setBank(bankRes);
        setProgress(progRes);
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || "无法连接 NestJS 后端服务");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const qMap = useMemo(() => new Map<string, Question>((bank?.questions || []).map((q) => [q.id, q])), [bank]);
  const setMap = useMemo(() => new Map<string, QuestionSet>((bank?.sets || []).map((s) => [s.id, s])), [bank]);

  // Global "/" search focus shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (e.key === "/" && tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Quiz timer tick
  useEffect(() => {
    if (view !== "quiz" || !quiz) return;
    if (quiz.mode === "exam" && quiz.examSubmitted) return;
    const id = window.setInterval(() => {
      setQuiz((prev) => {
        if (!prev) return prev;
        const nextSec = prev.elapsedSec + 1;
        if (prev.mode === "exam" && prev.countdownSec > 0 && nextSec >= prev.countdownSec && !prev.examSubmitted) {
          // Will trigger auto-submit effect below
          return { ...prev, elapsedSec: nextSec };
        }
        return { ...prev, elapsedSec: nextSec };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [view, quiz?.mode, quiz?.examSubmitted, quiz?.startedAt]);

  // Persist lastSession index to SQLite (debounced)
  useEffect(() => {
    if (!quiz || quiz.mode === "exam") return;
    if (sessionSaveTimerRef.current) window.clearTimeout(sessionSaveTimerRef.current);
    const snap = {
      title: quiz.title,
      qids: quiz.qids,
      index: quiz.index,
      mode: quiz.mode,
      bankId: quiz.bankId,
    };
    setProgress((p) => ({ ...p, lastSession: snap }));
    sessionSaveTimerRef.current = window.setTimeout(() => {
      api.saveLastSession(snap).catch(() => {});
    }, 450);
  }, [quiz?.index, quiz?.title, quiz?.mode, quiz?.bankId]);

  const navigate = (next: ViewName) => {
    setView(next);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const handleStartQuiz = (opts: StartQuizOptions) => {
    const validIds = opts.questionIds.filter((id) => qMap.has(id));
    if (!validIds.length) {
      toast("没有符合条件的题目！");
      return;
    }
    const mode = opts.mode || "practice";
    const startIdx = Math.min(Math.max(0, opts.startIndex || 0), validIds.length - 1);
    const bankId = opts.bankId || qMap.get(validIds[0])?.bankId;
    const newQuiz: QuizSession = {
      title: opts.title,
      qids: validIds,
      index: startIdx,
      mode,
      examSubmitted: false,
      attemptId:
        mode === "exam"
          ? `mock-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
          : undefined,
      bankId,
      returnView: opts.returnView || "chapters",
      startedAt: Date.now(),
      elapsedSec: 0,
      countdownSec: opts.examMinutes && opts.examMinutes > 0 ? opts.examMinutes * 60 : 0,
      answers: {},
      showSheet: true,
    };
    setQuiz(newQuiz);
    if (mode !== "exam") {
      const snap = { title: opts.title, qids: validIds, index: startIdx, mode, bankId };
      setProgress((p) => ({ ...p, lastSession: snap }));
      api.saveLastSession(snap).catch(() => {});
    }
    navigate("quiz");
  };

  const handleRecordAnswer = useCallback(
    (qid: string, outcome: OutcomeStatus, mode = "practice", userAnswer?: unknown) => {
      const day = todayKey();
      const now = Date.now();
      const isWrong = outcome === "err" || outcome === "fuzzy";

      // Optimistic state update
      setProgress((prev) => {
        const old = prev.records[qid] || { status: outcome, attempts: 0, wrongCount: 0, lastAt: 0 };
        const nextWrong = { ...prev.wrongBook };
        if (isWrong) nextWrong[qid] = true;
        return {
          ...prev,
          records: {
            ...prev.records,
            [qid]: {
              status: outcome,
              attempts: old.attempts + 1,
              wrongCount: old.wrongCount + (isWrong ? 1 : 0),
              lastAt: now,
            },
          },
          wrongBook: nextWrong,
          daily: { ...prev.daily, [day]: (prev.daily[day] || 0) + 1 },
          meta: {
            ...prev.meta,
            totalAttemptLogs: (prev.meta?.totalAttemptLogs ?? 0) + 1,
          },
        };
      });

      api.recordAnswer({ qid, status: outcome, mode, userAnswer }).catch((err) => {
        toast(`同步 SQLite 失败：${err.message}`);
      });
    },
    [toast],
  );

  const handleSubmitExam = useCallback(() => {
    if (!quiz || quiz.examSubmitted || examSubmittingRef.current) return;
    examSubmittingRef.current = true;
    const nextAnswers = { ...quiz.answers };
    let objectiveCount = 0;
    let correctCount = 0;
    let score = 0;
    let maxScore = 0;
    for (const qid of quiz.qids) {
      const q = qMap.get(qid);
      if (!q) continue;
      const cur = nextAnswers[qid] || { userVal: null, revealed: false, gradedStatus: null, draft: "" };
      let graded = cur.gradedStatus;
      if (isObjectiveAuto(q.type)) {
        objectiveCount++;
        const questionScore = Number(q.score) || 1;
        maxScore += questionScore;
        const res = evaluateObjective(q, cur.userVal);
        graded = res || "err";
        if (graded === "ok") {
          correctCount++;
          score += questionScore;
        }
        handleRecordAnswer(qid, graded, "exam", cur.userVal);
      }
      nextAnswers[qid] = { ...cur, revealed: true, gradedStatus: graded };
    }
    const submittedQuiz = { ...quiz, examSubmitted: true, answers: nextAnswers };
    if (quiz.attemptId) {
      const savedAnswers: Record<string, {
        userVal: unknown;
        gradedStatus: OutcomeStatus | null;
        draft: string;
      }> = {};
      for (const qid of quiz.qids) {
        const answer = nextAnswers[qid];
        savedAnswers[qid] = {
          userVal: answer?.userVal ?? null,
          gradedStatus: answer?.gradedStatus ?? null,
          draft: answer?.draft || "",
        };
      }
      api
        .saveMockAttempt({
          id: quiz.attemptId,
          bankId: quiz.bankId || qMap.get(quiz.qids[0])?.bankId || "kaoyan",
          title: quiz.title,
          qids: quiz.qids,
          answers: savedAnswers,
          elapsedSec: quiz.elapsedSec,
          durationSec: quiz.countdownSec,
          correctCount,
          objectiveCount,
          score,
          maxScore,
          createdAt: Date.now(),
        })
        .then(() => toast("已交卷！客观题已批改，整卷作答已保存到复盘记录。"))
        .catch((err) => toast(`交卷已批改，但复盘记录保存失败：${err.message}`))
        .finally(() => {
          setQuiz(submittedQuiz);
          examSubmittingRef.current = false;
        });
    } else {
      setQuiz(submittedQuiz);
      examSubmittingRef.current = false;
      toast("已交卷！客观题已批改并写入 SQLite 数据库。");
    }
  }, [quiz, qMap, handleRecordAnswer, toast]);

  // Auto-submit exam on countdown expiry
  useEffect(() => {
    if (quiz && quiz.mode === "exam" && quiz.countdownSec > 0 && !quiz.examSubmitted && quiz.elapsedSec >= quiz.countdownSec) {
      handleSubmitExam();
    }
  }, [quiz, handleSubmitExam]);

  const handleRemoveWrong = (qid: string) => {
    setProgress((prev) => {
      const next = { ...prev.wrongBook };
      delete next[qid];
      return { ...prev, wrongBook: next };
    });
    api.removeWrong(qid).catch(() => {});
    toast("已移出错题本 ✓");
  };

  const handleToggleBookmark = (qid: string) => {
    const nextVal = !progress.bookmarks[qid];
    setProgress((prev) => {
      const next = { ...prev.bookmarks };
      if (nextVal) next[qid] = true;
      else delete next[qid];
      return { ...prev, bookmarks: next };
    });
    api.setBookmark(qid, nextVal).catch(() => {});
    toast(nextVal ? "已加入收藏夹 ⭐" : "已取消收藏");
  };

  const handleSaveNote = (qid: string, content: string) => {
    setProgress((prev) => {
      const next = { ...prev.notes };
      if (content.trim()) next[qid] = content;
      else delete next[qid];
      return { ...prev, notes: next };
    });
    if (noteTimersRef.current[qid]) window.clearTimeout(noteTimersRef.current[qid]);
    noteTimersRef.current[qid] = window.setTimeout(() => {
      api.setNote(qid, content).catch(() => {});
    }, 350);
  };

  const handleRateFlashcard = (fcId: string, status: FlashcardStatus) => {
    setProgress((prev) => ({
      ...prev,
      flashcards: { ...prev.flashcards, [fcId]: status },
    }));
    api.setFlashcard(fcId, status).catch(() => {});
  };

  const handleImportJson = async (data: Partial<ProgressSnapshot>, merge: boolean) => {
    const res = await api.importState(data, merge);
    setProgress(res.snapshot);
    toast(`已成功导入 ${res.importedRecords} 条做题记录至 SQLite ✓`);
  };

  const handleMigrateLegacy = async () => {
    if (!legacyDraft) return;
    try {
      await handleImportJson(legacyDraft.data, true);
      localStorage.setItem(LEGACY_MIGRATED_KEY, "1");
      setLegacyDraft(null);
    } catch (e: any) {
      toast(`迁移失败：${e.message}`);
    }
  };

  const handleReloadBank = async () => {
    try {
      await api.reloadBank();
      const fresh = await api.getBank();
      setBank(fresh);
      toast(`题库已热重载（共 ${fresh.meta.totalQuestions} 题）✓`);
    } catch (e: any) {
      toast(`重载失败：${e.message}`);
    }
  };

  const handleOpenReview = (attemptId: string) => {
    setFocusAttemptId(attemptId);
    navigate("reviews");
  };

  const handleResetAll = async () => {
    await api.resetAll();
    const fresh = await api.getProgress();
    setProgress(fresh);
    toast("已清空 SQLite 全部记录");
    navigate("dashboard");
  };

  if (loading) {
    return (
      <div className="empty-state" style={{ paddingTop: 120 }}>
        <div className="empty-icon">📚</div>
        <h3>正在连接本地 SQLite 题库服务...</h3>
      </div>
    );
  }

  if (loadError || !bank) {
    return (
      <div className="empty-state" style={{ paddingTop: 120 }}>
        <div className="empty-icon">⚠️</div>
        <h3>无法加载题库或连接后端</h3>
        <p>{loadError}</p>
        <p>
          请确认已通过 <code>./考研刷题系统/start.sh</code> 或 <code>pnpm dev</code> 启动 NestJS 服务。
        </p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        view={view}
        bank={bank}
        progress={progress}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={navigate}
        onToggleTheme={toggleTheme}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn mobile-menu-btn" onClick={() => setSidebarOpen(true)} title="打开菜单">
            ☰
          </button>
          <div className="topbar-title">
            {view === "quiz" && quiz ? quiz.title : VIEW_TITLES[view]}
          </div>
          <div className="topbar-right">
            <div className="search-box">
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  const v = e.target.value;
                  setSearchQuery(v);
                  if (v.trim()) setView("search");
                  else if (view === "search") setView("dashboard");
                }}
                placeholder="搜索题目、知识点、术语... (按 / 聚焦)"
              />
              {searchQuery && (
                <button
                  className="search-clear"
                  onClick={() => {
                    setSearchQuery("");
                    if (view === "search") setView("dashboard");
                  }}
                >
                  ✕
                </button>
              )}
            </div>
            <div className="today-pill" title="今日已刷题数（SQLite 实时统计）">
              🔥 今日 {progress.daily[todayKey()] || 0} 题
            </div>
          </div>
        </header>

        <div className="view-container">
          {legacyDraft && (
            <div className="migration-banner">
              <div>
                <div style={{ fontWeight: 800, fontSize: 14.5 }}>
                  🔄 检测到当前浏览器存有旧版刷题记录（已刷 {legacyDraft.doneCount} 题 · 错题{" "}
                  {legacyDraft.wrongCount} 题 · 收藏 {legacyDraft.bmCount} 题）
                </div>
                <div style={{ fontSize: 12.5, color: "var(--text-2)", marginTop: 2 }}>
                  点击右侧按钮即可合并写入本地 SQLite 数据库，之后换浏览器、换 IP 或手机访问都永久同步！
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="btn primary sm" onClick={handleMigrateLegacy}>
                  一键合并导入 SQLite
                </button>
                <button
                  className="btn outline sm"
                  onClick={() => {
                    localStorage.setItem(LEGACY_MIGRATED_KEY, "1");
                    setLegacyDraft(null);
                  }}
                >
                  暂不导入
                </button>
              </div>
            </div>
          )}

          {view === "dashboard" && (
            <DashboardView
              bank={bank}
              progress={progress}
              onStartQuiz={handleStartQuiz}
              onNavigate={navigate}
              onSelectChapterSubject={(sid) => {
                setChapterSubject(sid);
                navigate("chapters");
              }}
            />
          )}

          {view === "banks" && (
            <QuestionBankView
              bank={bank}
              progress={progress}
              onStartQuiz={handleStartQuiz}
              onNavigate={navigate}
            />
          )}

          {view === "chapters" && (
            <ChaptersView
              bank={bank}
              progress={progress}
              subjectFilter={chapterSubject}
              onSubjectFilter={setChapterSubject}
              onStartQuiz={handleStartQuiz}
              onOpenKnowledge={(setId) => {
                setFocusKnowSetId(setId);
                navigate("knowledge");
              }}
            />
          )}

          {view === "custom" && (
            <CustomBuilderView bank={bank} progress={progress} onStartQuiz={handleStartQuiz} />
          )}

          {view === "mock" && <MockHubView bank={bank} onStartQuiz={handleStartQuiz} />}

          {view === "reviews" && (
            <MockReviewView
              bank={bank}
              qMap={qMap}
              focusAttemptId={focusAttemptId}
              onStartQuiz={handleStartQuiz}
              onToast={toast}
              onFocusHandled={() => setFocusAttemptId(null)}
            />
          )}

          {view === "quiz" && quiz && (
            <QuizRunnerView
              bank={bank}
              qMap={qMap}
              progress={progress}
              quiz={quiz}
              onUpdateQuiz={(fn) => setQuiz((prev) => (prev ? fn(prev) : prev))}
              onRecordAnswer={handleRecordAnswer}
              onRemoveWrong={handleRemoveWrong}
              onToggleBookmark={handleToggleBookmark}
              onSaveNote={handleSaveNote}
              onSubmitExam={handleSubmitExam}
              onStartQuiz={handleStartQuiz}
              onOpenReview={handleOpenReview}
              onBack={() => navigate(quiz.returnView || "dashboard")}
              onToast={toast}
            />
          )}

          {view === "wrong" && (
            <WrongBookView
              bank={bank}
              qMap={qMap}
              progress={progress}
              onRemoveWrong={handleRemoveWrong}
              onStartQuiz={handleStartQuiz}
            />
          )}

          {view === "bookmarks" && (
            <BookmarksView bank={bank} qMap={qMap} progress={progress} onStartQuiz={handleStartQuiz} />
          )}

          {view === "flashcards" && (
            <FlashcardsView
              bank={bank}
              progress={progress}
              onRateFlashcard={handleRateFlashcard}
              onToast={toast}
            />
          )}

          {view === "knowledge" && (
            <KnowledgeView
              bank={bank}
              setMap={setMap}
              focusSetId={focusKnowSetId}
              onStartQuiz={handleStartQuiz}
            />
          )}

          {view === "past" && <PastExamsView bank={bank} />}

          {view === "search" && (
            <SearchView bank={bank} query={searchQuery} onStartQuiz={handleStartQuiz} />
          )}
        </div>
      </main>

      <SettingsModal
        open={settingsOpen}
        bank={bank}
        qMap={qMap}
        progress={progress}
        onClose={() => setSettingsOpen(false)}
        onImportJson={handleImportJson}
        onReloadBank={handleReloadBank}
        onResetAll={handleResetAll}
        onToast={toast}
      />

      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
