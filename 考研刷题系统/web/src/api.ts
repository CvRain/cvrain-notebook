import type {
  BankData,
  FlashcardStatus,
  LastSession,
  MockAttempt,
  OutcomeStatus,
  ProgressSnapshot,
} from "./types";

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(`API ${res.status}: ${msg}`);
  }
  return res.json();
}

export const api = {
  getBank: () => req<BankData>("/api/bank"),
  reloadBank: () => req<{ ok: boolean; totalQuestions: number }>("/api/bank/reload", { method: "POST" }),

  getProgress: () => req<ProgressSnapshot>("/api/progress"),

  getMockAttempts: (bankId?: string, limit = 50) => {
    const params = new URLSearchParams();
    if (bankId) params.set("bankId", bankId);
    params.set("limit", String(limit));
    return req<MockAttempt[]>(`/api/progress/mock-attempts?${params.toString()}`);
  },

  saveMockAttempt: (attempt: MockAttempt) =>
    req<{ ok: boolean; id: string; savedAt: number }>("/api/progress/mock-attempts", {
      method: "POST",
      body: JSON.stringify(attempt),
    }),

  removeMockAttempt: (id: string) =>
    req<{ ok: boolean; id: string }>(
      `/api/progress/mock-attempts/${encodeURIComponent(id)}`,
      { method: "DELETE" },
    ),

  recordAnswer: (payload: {
    qid: string;
    status: OutcomeStatus;
    mode?: string;
    userAnswer?: unknown;
    elapsedSec?: number;
  }) =>
    req<{
      ok: boolean;
      qid: string;
      record: { status: OutcomeStatus; attempts: number; wrongCount: number; lastAt: number };
      addedToWrong: boolean;
      dayKey: string;
      todayCount: number;
    }>("/api/progress/answer", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  removeWrong: (qid: string) =>
    req<{ ok: boolean }>(`/api/progress/wrong/${encodeURIComponent(qid)}`, { method: "DELETE" }),

  setBookmark: (qid: string, bookmarked: boolean) =>
    req<{ ok: boolean }>(`/api/progress/bookmark/${encodeURIComponent(qid)}`, {
      method: "PUT",
      body: JSON.stringify({ bookmarked }),
    }),

  setNote: (qid: string, content: string) =>
    req<{ ok: boolean }>(`/api/progress/note/${encodeURIComponent(qid)}`, {
      method: "PUT",
      body: JSON.stringify({ content }),
    }),

  setFlashcard: (fcId: string, status: FlashcardStatus) =>
    req<{ ok: boolean }>(`/api/progress/flashcard/${encodeURIComponent(fcId)}`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    }),

  saveLastSession: (lastSession: LastSession | null) =>
    req<{ ok: boolean }>("/api/progress/session", {
      method: "PUT",
      body: JSON.stringify({ lastSession }),
    }),

  importState: (data: Partial<ProgressSnapshot>, merge = true) =>
    req<{ ok: boolean; importedRecords: number; snapshot: ProgressSnapshot }>("/api/progress/import", {
      method: "POST",
      body: JSON.stringify({ data, merge }),
    }),

  resetAll: () => req<{ ok: boolean }>("/api/progress", { method: "DELETE" }),
};
