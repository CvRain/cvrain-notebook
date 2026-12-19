import React from "react";
import type { BankData, ProgressSnapshot, Question } from "../types";
import { downloadFile, subjectShort, todayKey } from "../utils/helpers";

interface Props {
  open: boolean;
  bank: BankData;
  qMap: Map<string, Question>;
  progress: ProgressSnapshot;
  onClose: () => void;
  onImportJson: (data: Partial<ProgressSnapshot>, merge: boolean) => Promise<void>;
  onReloadBank: () => Promise<void>;
  onResetAll: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const SettingsModal: React.FC<Props> = ({
  open,
  bank,
  qMap,
  progress,
  onClose,
  onImportJson,
  onReloadBank,
  onResetAll,
  onToast,
}) => {
  if (!open) return null;

  const handleExportJson = () => {
    downloadFile(
      `湘农考研SQLite备份-${todayKey()}.json`,
      JSON.stringify(progress, null, 2),
      "application/json",
    );
    onToast("已从 SQLite 导出完整 JSON 备份 ✓");
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        await onImportJson(parsed, true);
        onClose();
      } catch {
        onToast("备份文件格式错误！");
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  const handleExportAnki = () => {
    const lines = bank.flashcards.map((f) => {
      const front = `${f.term}（${subjectShort(f.subjectId, bank.meta.subjects)} · ${f.chapterTitle}）`.replace(
        /[\t\r\n]+/g,
        " ",
      );
      const back = f.defText.replace(/[\t\r\n]+/g, " ");
      return `${front}\t${back}`;
    });
    downloadFile(`湘农考研-必背术语-${bank.flashcards.length}条-Anki.tsv`, lines.join("\n"));
    onToast(`已导出 ${bank.flashcards.length} 条术语（Anki TSV）✓`);
  };

  const handleExportWrongMd = () => {
    const wrongQs = Object.keys(progress.wrongBook)
      .map((id) => qMap.get(id))
      .filter((q): q is Question => !!q);
    if (!wrongQs.length) {
      onToast("错题本当前为空！");
      return;
    }
    const md = [
      `# 湖南农业大学考研错题本（导出日期：${todayKey()}，共 ${wrongQs.length} 题）\n`,
      ...wrongQs.map((q, i) => {
        const opts = q.options ? "\n" + q.options.map((o) => `- ${o.key}. ${o.text}`).join("\n") : "";
        const note = progress.notes[q.id] ? `\n> **我的笔记**：${progress.notes[q.id]}\n` : "";
        return `## ${i + 1}. [${subjectShort(q.subjectId, bank.meta.subjects)} · ${q.typeLabel}] ${q.setTitle}\n\n${q.stemText}${opts}\n\n**参考答案**：${q.answerPlain}\n${note}\n---\n`;
      }),
    ].join("\n");
    downloadFile(`湘农考研错题本-${todayKey()}.md`, md, "text/markdown;charset=utf-8");
    onToast(`已导出 ${wrongQs.length} 道错题为 Markdown ✓`);
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-header">
          <h3>⚙️ SQLite 数据管理与导出</h3>
          <button className="icon-btn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="setting-row">
            <div>
              <div className="setting-title">本地 SQLite 数据库状态</div>
              <div className="setting-desc" style={{ wordBreak: "break-all" }}>
                文件位置：<code>{progress.meta?.dbPath || "data/study_progress.db"}</code>
                <br />
                历史作答流水：{progress.meta?.totalAttemptLogs ?? 0} 条 · 跨浏览器/局域网自动同步
              </div>
            </div>
            <span className="tag green">已连接</span>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">导出 JSON 快照备份</div>
              <div className="setting-desc">导出全部做题记录、错题本、收藏、笔记与闪卡进度。</div>
            </div>
            <button className="btn primary" onClick={handleExportJson}>
              导出备份
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">合并导入 JSON 备份</div>
              <div className="setting-desc">支持导入旧版或其它电脑导出的 JSON 备份并合并进 SQLite。</div>
            </div>
            <label className="btn secondary file-label">
              选择文件
              <input type="file" accept=".json" hidden onChange={handleFileChange} />
            </label>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">导出必背术语到 Anki（TSV）</div>
              <div className="setting-desc">导出全部 {bank.flashcards.length} 条术语，直接导入 Anki 手机端。</div>
            </div>
            <button className="btn secondary" onClick={handleExportAnki}>
              导出 Anki
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">导出错题本为 Markdown</div>
              <div className="setting-desc">把当前错题本连同答案与个人笔记导出为 Markdown 文件。</div>
            </div>
            <button className="btn secondary" onClick={handleExportWrongMd}>
              导出错题 MD
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">热重载题库数据</div>
              <div className="setting-desc">重新运行 build_bank.py 后，点此无需重启服务即可加载新题。</div>
            </div>
            <button className="btn outline" onClick={onReloadBank}>
              重载题库
            </button>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">清空 SQLite 全部刷题记录</div>
              <div className="setting-desc">不可恢复，建议先导出备份。</div>
            </div>
            <button
              className="btn danger"
              onClick={async () => {
                if (confirm("确定要清空 SQLite 中的全部刷题记录、错题本、收藏和笔记吗？")) {
                  await onResetAll();
                  onClose();
                }
              }}
            >
              重置数据
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
