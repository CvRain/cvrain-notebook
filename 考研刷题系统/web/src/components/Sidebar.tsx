import React from "react";
import type { BankData, ProgressSnapshot, ViewName } from "../types";

interface Props {
  view: ViewName;
  bank: BankData;
  progress: ProgressSnapshot;
  open: boolean;
  onClose: () => void;
  onNavigate: (v: ViewName) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<Props> = ({
  view,
  bank,
  progress,
  open,
  onClose,
  onNavigate,
  onToggleTheme,
  onOpenSettings,
}) => {
  const wrongCnt = Object.keys(progress.wrongBook).length;
  const bmCnt = Object.keys(progress.bookmarks).length;
  const fcMastered = Object.values(progress.flashcards).filter((v) => v === "mastered").length;

  const navBtn = (id: ViewName, icon: string, label: string, badge?: string | number, danger?: boolean) => (
    <button
      key={id}
      className={`nav-item ${view === id ? "active" : ""}`}
      onClick={() => onNavigate(id)}
    >
      <span className="nav-icon">{icon}</span>
      <span>{label}</span>
      {badge !== undefined && (
        <span className={`nav-badge ${danger ? "danger" : ""}`}>{badge}</span>
      )}
    </button>
  );

  return (
    <>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-logo">农</div>
          <div className="brand-text">
            <div className="brand-title">多题库刷题系统</div>
            <div className="brand-sub">考研题库 · 独立认证题库</div>
          </div>
          <button className="icon-btn mobile-close" onClick={onClose} title="关闭菜单">
            ✕
          </button>
        </div>

        <nav className="nav-list">
          {navBtn("dashboard", "📊", "学习总览")}
          {navBtn(
            "banks",
            "🗂️",
            "独立题库与组卷",
            bank.meta.banks.filter((item) => item.standalone).length,
          )}
          {navBtn("chapters", "📚", "分章刷题")}
          {navBtn("custom", "🎛️", "自由组题")}
          {navBtn("mock", "⏱️", "模拟考场")}
          {navBtn("reviews", "📋", "模考复盘")}
          <div className="nav-divider" />
          {navBtn("wrong", "❌", "错题本", wrongCnt, wrongCnt > 0)}
          {navBtn("bookmarks", "⭐", "收藏与笔记", bmCnt)}
          <div className="nav-divider" />
          {navBtn("flashcards", "🃏", "必背术语闪卡", `${fcMastered}/${bank.meta.totalFlashcards}`)}
          {navBtn("knowledge", "🗺️", "知识地图与辨析")}
          {navBtn("past", "📜", "历年真题库")}
        </nav>

        <div className="sidebar-footer">
          <div className="db-pill" title={progress.meta?.dbPath || "SQLite 持久化已连接"}>
            💾 SQLite 本地实时同步
          </div>
          <div className="sidebar-actions">
            <button className="ghost-btn" onClick={onToggleTheme}>
              🌓 主题
            </button>
            <button className="ghost-btn" onClick={onOpenSettings}>
              ⚙️ 数据管理
            </button>
          </div>
          <div className="sidebar-meta">
            共 {bank.meta.totalQuestions} 题 · {bank.meta.totalSets} 套 · {bank.meta.totalFlashcards} 术语
          </div>
        </div>
      </aside>
      <div className={`sidebar-backdrop ${open ? "open" : ""}`} onClick={onClose} />
    </>
  );
};
