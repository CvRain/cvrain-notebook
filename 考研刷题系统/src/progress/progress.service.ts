import { Injectable, BadRequestException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";

export interface AnswerDto {
  qid: string;
  status: "ok" | "err" | "fuzzy";
  mode?: string;
  userAnswer?: unknown;
  elapsedSec?: number;
}

export interface MockAttemptDto {
  id: string;
  bankId: string;
  title: string;
  qids: string[];
  answers: Record<string, {
    userVal?: unknown;
    gradedStatus?: "ok" | "err" | "fuzzy" | null;
    draft?: string;
  }>;
  elapsedSec?: number;
  durationSec?: number;
  correctCount?: number;
  objectiveCount?: number;
  score?: number;
  maxScore?: number;
}

export interface LegacyStatePayload {
  records?: Record<string, { status: string; attempts: number; wrongCount: number; lastAt: number }>;
  wrongBook?: Record<string, boolean>;
  bookmarks?: Record<string, boolean>;
  notes?: Record<string, string>;
  flashcards?: Record<string, string>;
  daily?: Record<string, number>;
  lastSession?: any;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

@Injectable()
export class ProgressService {
  constructor(private readonly dbService: DatabaseService) {}

  getSnapshot() {
    const db = this.dbService.db;

    const records: Record<string, { status: string; attempts: number; wrongCount: number; lastAt: number }> = {};
    for (const row of db.prepare("SELECT qid, status, attempts, wrong_count, last_at FROM question_records").all()) {
      records[row.qid] = {
        status: row.status,
        attempts: row.attempts,
        wrongCount: row.wrong_count,
        lastAt: row.last_at,
      };
    }

    const wrongBook: Record<string, boolean> = {};
    for (const row of db.prepare("SELECT qid FROM wrong_book").all()) {
      wrongBook[row.qid] = true;
    }

    const bookmarks: Record<string, boolean> = {};
    for (const row of db.prepare("SELECT qid FROM bookmarks").all()) {
      bookmarks[row.qid] = true;
    }

    const notes: Record<string, string> = {};
    for (const row of db.prepare("SELECT qid, content FROM notes").all()) {
      notes[row.qid] = row.content;
    }

    const flashcards: Record<string, string> = {};
    for (const row of db.prepare("SELECT fc_id, status FROM flashcard_records").all()) {
      flashcards[row.fc_id] = row.status;
    }

    const daily: Record<string, number> = {};
    for (const row of db.prepare("SELECT day_key, practiced_count FROM daily_stats").all()) {
      daily[row.day_key] = row.practiced_count;
    }

    let lastSession: any = null;
    const kvRow = db.prepare("SELECT value FROM app_kv WHERE key = ?").get("lastSession");
    if (kvRow?.value) {
      try {
        lastSession = JSON.parse(kvRow.value);
      } catch {
        lastSession = null;
      }
    }

    const totalAttemptsRow = db.prepare("SELECT COUNT(*) as cnt FROM attempt_logs").get();

    return {
      records,
      wrongBook,
      bookmarks,
      notes,
      flashcards,
      daily,
      lastSession,
      meta: {
        dbPath: this.dbService.dbPath,
        totalAttemptLogs: totalAttemptsRow?.cnt ?? 0,
      },
    };
  }

  recordAnswer(dto: AnswerDto) {
    if (!dto?.qid || !["ok", "err", "fuzzy"].includes(dto.status)) {
      throw new BadRequestException("Invalid answer payload");
    }
    const db = this.dbService.db;
    const now = Date.now();
    const day = todayKey();
    const isWrong = dto.status === "err" || dto.status === "fuzzy";

    return this.dbService.runTransaction(() => {
      const existing = db
        .prepare("SELECT attempts, wrong_count FROM question_records WHERE qid = ?")
        .get(dto.qid);

      const attempts = (existing?.attempts ?? 0) + 1;
      const wrongCount = (existing?.wrong_count ?? 0) + (isWrong ? 1 : 0);

      db.prepare(
        `INSERT INTO question_records (qid, status, attempts, wrong_count, last_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(qid) DO UPDATE SET
           status = excluded.status,
           attempts = excluded.attempts,
           wrong_count = excluded.wrong_count,
           last_at = excluded.last_at`,
      ).run(dto.qid, dto.status, attempts, wrongCount, now);

      db.prepare(
        `INSERT INTO attempt_logs (qid, status, mode, user_answer, elapsed_sec, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      ).run(
        dto.qid,
        dto.status,
        dto.mode || "practice",
        dto.userAnswer !== undefined ? JSON.stringify(dto.userAnswer) : null,
        dto.elapsedSec ?? 0,
        now,
      );

      if (isWrong) {
        db.prepare(
          `INSERT INTO wrong_book (qid, added_at) VALUES (?, ?)
           ON CONFLICT(qid) DO UPDATE SET added_at = excluded.added_at`,
        ).run(dto.qid, now);
      }

      db.prepare(
        `INSERT INTO daily_stats (day_key, practiced_count) VALUES (?, 1)
         ON CONFLICT(day_key) DO UPDATE SET practiced_count = practiced_count + 1`,
      ).run(day);

      const dayRow = db.prepare("SELECT practiced_count FROM daily_stats WHERE day_key = ?").get(day);

      return {
        ok: true,
        qid: dto.qid,
        record: { status: dto.status, attempts, wrongCount, lastAt: now },
        addedToWrong: isWrong,
        dayKey: day,
        todayCount: dayRow?.practiced_count ?? 1,
      };
    });
  }

  removeWrong(qid: string) {
    this.dbService.db.prepare("DELETE FROM wrong_book WHERE qid = ?").run(qid);
    return { ok: true, qid };
  }

  setBookmark(qid: string, bookmarked: boolean) {
    const db = this.dbService.db;
    if (bookmarked) {
      db.prepare(
        `INSERT INTO bookmarks (qid, added_at) VALUES (?, ?)
         ON CONFLICT(qid) DO UPDATE SET added_at = excluded.added_at`,
      ).run(qid, Date.now());
    } else {
      db.prepare("DELETE FROM bookmarks WHERE qid = ?").run(qid);
    }
    return { ok: true, qid, bookmarked };
  }

  setNote(qid: string, content: string) {
    const db = this.dbService.db;
    const trimmed = (content ?? "").trim();
    if (trimmed) {
      db.prepare(
        `INSERT INTO notes (qid, content, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(qid) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
      ).run(qid, content, Date.now());
    } else {
      db.prepare("DELETE FROM notes WHERE qid = ?").run(qid);
    }
    return { ok: true, qid, saved: !!trimmed };
  }

  setFlashcard(fcId: string, status: string) {
    if (!["mastered", "fuzzy", "forgot"].includes(status)) {
      throw new BadRequestException("Invalid flashcard status");
    }
    this.dbService.db
      .prepare(
        `INSERT INTO flashcard_records (fc_id, status, review_count, updated_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(fc_id) DO UPDATE SET
           status = excluded.status,
           review_count = review_count + 1,
           updated_at = excluded.updated_at`,
      )
      .run(fcId, status, Date.now());
    return { ok: true, fcId, status };
  }

  saveLastSession(lastSession: any) {
    const db = this.dbService.db;
    if (lastSession) {
      db.prepare(
        `INSERT INTO app_kv (key, value, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      ).run("lastSession", JSON.stringify(lastSession), Date.now());
    } else {
      db.prepare("DELETE FROM app_kv WHERE key = ?").run("lastSession");
    }
    return { ok: true };
  }

  getAttempts(limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 500);
    return this.dbService.db
      .prepare(
        "SELECT id, qid, status, mode, user_answer, elapsed_sec, created_at FROM attempt_logs ORDER BY created_at DESC LIMIT ?",
      )
      .all(safeLimit);
  }

  saveMockAttempt(dto: MockAttemptDto) {
    if (
      !dto?.id ||
      !/^[A-Za-z0-9._:-]{6,120}$/.test(dto.id) ||
      !dto.bankId ||
      !dto.title ||
      !Array.isArray(dto.qids) ||
      dto.qids.length === 0 ||
      dto.qids.length > 3000 ||
      !dto.answers ||
      typeof dto.answers !== "object"
    ) {
      throw new BadRequestException("Invalid mock attempt payload");
    }

    const qids = [...new Set(dto.qids.filter((qid) => typeof qid === "string" && qid))];
    if (qids.length !== dto.qids.length) {
      throw new BadRequestException("Mock attempt contains invalid or duplicate question IDs");
    }

    const answers: Record<string, unknown> = {};
    for (const qid of qids) {
      const answer = dto.answers[qid];
      if (!answer || typeof answer !== "object") continue;
      const status = answer.gradedStatus;
      if (status !== null && status !== undefined && !["ok", "err", "fuzzy"].includes(status)) {
        throw new BadRequestException(`Invalid answer status for ${qid}`);
      }
      answers[qid] = {
        userVal: answer.userVal ?? null,
        gradedStatus: status ?? null,
        draft: typeof answer.draft === "string" ? answer.draft.slice(0, 20000) : "",
      };
    }

    const now = Date.now();
    this.dbService.db
      .prepare(
        `INSERT INTO mock_attempts (
           id, bank_id, title, qids, answers, elapsed_sec, duration_sec,
           correct_count, objective_count, score, max_score, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           bank_id = excluded.bank_id,
           title = excluded.title,
           qids = excluded.qids,
           answers = excluded.answers,
           elapsed_sec = excluded.elapsed_sec,
           duration_sec = excluded.duration_sec,
           correct_count = excluded.correct_count,
           objective_count = excluded.objective_count,
           score = excluded.score,
           max_score = excluded.max_score`,
      )
      .run(
        dto.id,
        String(dto.bankId).slice(0, 80),
        String(dto.title).slice(0, 300),
        JSON.stringify(qids),
        JSON.stringify(answers),
        Math.max(0, Math.round(Number(dto.elapsedSec) || 0)),
        Math.max(0, Math.round(Number(dto.durationSec) || 0)),
        Math.max(0, Math.round(Number(dto.correctCount) || 0)),
        Math.max(0, Math.round(Number(dto.objectiveCount) || 0)),
        Number(dto.score) || 0,
        Number(dto.maxScore) || 0,
        now,
      );

    return { ok: true, id: dto.id, savedAt: now };
  }

  getMockAttempts(bankId?: string, limit = 50) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 500);
    const rows = bankId
      ? this.dbService.db
          .prepare(
            `SELECT * FROM mock_attempts
             WHERE bank_id = ?
             ORDER BY created_at DESC LIMIT ?`,
          )
          .all(bankId, safeLimit)
      : this.dbService.db
          .prepare(
            `SELECT * FROM mock_attempts
             ORDER BY created_at DESC LIMIT ?`,
          )
          .all(safeLimit);

    return rows.map((row) => {
      let qids: string[] = [];
      let answers: Record<string, unknown> = {};
      try {
        qids = JSON.parse(row.qids);
      } catch {
        qids = [];
      }
      try {
        answers = JSON.parse(row.answers);
      } catch {
        answers = {};
      }
      return {
        id: row.id,
        bankId: row.bank_id,
        title: row.title,
        qids,
        answers,
        elapsedSec: row.elapsed_sec,
        durationSec: row.duration_sec,
        correctCount: row.correct_count,
        objectiveCount: row.objective_count,
        score: row.score,
        maxScore: row.max_score,
        createdAt: row.created_at,
      };
    });
  }

  removeMockAttempt(id: string) {
    this.dbService.db.prepare("DELETE FROM mock_attempts WHERE id = ?").run(id);
    return { ok: true, id };
  }

  importState(payload: LegacyStatePayload, merge = true) {
    if (!payload || typeof payload !== "object") {
      throw new BadRequestException("Invalid import payload");
    }
    const db = this.dbService.db;
    const now = Date.now();

    return this.dbService.runTransaction(() => {
      if (!merge) {
        db.exec(`
          DELETE FROM question_records;
          DELETE FROM wrong_book;
          DELETE FROM bookmarks;
          DELETE FROM notes;
          DELETE FROM flashcard_records;
          DELETE FROM daily_stats;
          DELETE FROM app_kv;
          DELETE FROM mock_attempts;
        `);
      }

      let importedRecords = 0;
      if (payload.records && typeof payload.records === "object") {
        const stmt = db.prepare(
          `INSERT INTO question_records (qid, status, attempts, wrong_count, last_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(qid) DO UPDATE SET
             status = CASE WHEN excluded.last_at >= question_records.last_at THEN excluded.status ELSE question_records.status END,
             attempts = MAX(question_records.attempts, excluded.attempts),
             wrong_count = MAX(question_records.wrong_count, excluded.wrong_count),
             last_at = MAX(question_records.last_at, excluded.last_at)`,
        );
        for (const [qid, rec] of Object.entries(payload.records)) {
          if (!rec || !rec.status) continue;
          stmt.run(qid, rec.status, Number(rec.attempts) || 1, Number(rec.wrongCount) || 0, Number(rec.lastAt) || now);
          importedRecords++;
        }
      }

      if (payload.wrongBook && typeof payload.wrongBook === "object") {
        const stmt = db.prepare("INSERT OR IGNORE INTO wrong_book (qid, added_at) VALUES (?, ?)");
        for (const [qid, v] of Object.entries(payload.wrongBook)) {
          if (v) stmt.run(qid, now);
        }
      }

      if (payload.bookmarks && typeof payload.bookmarks === "object") {
        const stmt = db.prepare("INSERT OR IGNORE INTO bookmarks (qid, added_at) VALUES (?, ?)");
        for (const [qid, v] of Object.entries(payload.bookmarks)) {
          if (v) stmt.run(qid, now);
        }
      }

      if (payload.notes && typeof payload.notes === "object") {
        const stmt = db.prepare(
          `INSERT INTO notes (qid, content, updated_at) VALUES (?, ?, ?)
           ON CONFLICT(qid) DO UPDATE SET content = excluded.content, updated_at = excluded.updated_at`,
        );
        for (const [qid, content] of Object.entries(payload.notes)) {
          if (typeof content === "string" && content.trim()) {
            stmt.run(qid, content, now);
          }
        }
      }

      if (payload.flashcards && typeof payload.flashcards === "object") {
        const stmt = db.prepare(
          `INSERT INTO flashcard_records (fc_id, status, review_count, updated_at)
           VALUES (?, ?, 1, ?)
           ON CONFLICT(fc_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at`,
        );
        for (const [fcId, status] of Object.entries(payload.flashcards)) {
          if (["mastered", "fuzzy", "forgot"].includes(status)) {
            stmt.run(fcId, status, now);
          }
        }
      }

      if (payload.daily && typeof payload.daily === "object") {
        const stmt = db.prepare(
          `INSERT INTO daily_stats (day_key, practiced_count) VALUES (?, ?)
           ON CONFLICT(day_key) DO UPDATE SET practiced_count = MAX(daily_stats.practiced_count, excluded.practiced_count)`,
        );
        for (const [dayKey, cnt] of Object.entries(payload.daily)) {
          if (Number(cnt) > 0) stmt.run(dayKey, Number(cnt));
        }
      }

      if (payload.lastSession) {
        db.prepare(
          `INSERT INTO app_kv (key, value, updated_at) VALUES ('lastSession', ?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        ).run(JSON.stringify(payload.lastSession), now);
      }

      return { ok: true, importedRecords, snapshot: this.getSnapshot() };
    });
  }

  resetAll() {
    this.dbService.runTransaction(() => {
      this.dbService.db.exec(`
        DELETE FROM question_records;
        DELETE FROM attempt_logs;
        DELETE FROM wrong_book;
        DELETE FROM bookmarks;
        DELETE FROM notes;
        DELETE FROM flashcard_records;
        DELETE FROM daily_stats;
        DELETE FROM app_kv;
        DELETE FROM mock_attempts;
      `);
    });
    return { ok: true };
  }
}
