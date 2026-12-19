import type { Question, SubjectMeta } from "../types";

export function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function subjectTagClass(subjId: string): string {
  if (subjId === "341-c") return "blue";
  if (subjId === "341-db") return "green";
  if (subjId === "341-net") return "violet";
  if (subjId === "842") return "amber";
  if (subjId === "isv-3") return "teal";
  return "";
}

export function subjectShort(subjId: string, subjects: SubjectMeta[]): string {
  return subjects.find((s) => s.id === subjId)?.shortName || subjId;
}

export function isObjectiveAuto(type: string): boolean {
  return ["single", "multi", "judge", "match"].includes(type);
}

export function evaluateObjective(q: Question, userVal: any): "ok" | "err" | null {
  if (userVal === null || userVal === undefined) return null;
  if (q.type === "single") return userVal === q.answerKey ? "ok" : "err";
  if (q.type === "judge") return userVal === q.answerKey ? "ok" : "err";
  if (q.type === "multi") {
    if (!Array.isArray(userVal) || !userVal.length) return null;
    const a = [...userVal].sort().join("");
    const b = [...((q.answerKey as string[]) || [])].sort().join("");
    return a === b ? "ok" : "err";
  }
  if (q.type === "match") {
    const key = (q.answerKey as Record<string, string>) || {};
    const keys = Object.keys(key);
    if (!keys.length) return null;
    return keys.every((k) => userVal[k] === key[k]) ? "ok" : "err";
  }
  return null;
}

export function downloadFile(filename: string, content: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
