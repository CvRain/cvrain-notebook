import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import * as fs from "fs";
import * as path from "path";

// Node v22+/v26 built-in synchronous SQLite (zero native compilation)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require("node:sqlite");

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  public db: any;
  public readonly dbPath: string;

  constructor() {
    const projectRoot = path.resolve(__dirname, "..", "..", "..");
    const defaultPath = path.join(projectRoot, "data", "study_progress.db");
    this.dbPath = process.env.DB_PATH || defaultPath;
  }

  onModuleInit() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec("PRAGMA journal_mode = WAL;");
    this.db.exec("PRAGMA synchronous = NORMAL;");
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  onModuleDestroy() {
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // ignore close errors during shutdown
      }
    }
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS question_records (
        qid TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        wrong_count INTEGER NOT NULL DEFAULT 0,
        last_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attempt_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        qid TEXT NOT NULL,
        status TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'practice',
        user_answer TEXT,
        elapsed_sec INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_attempt_logs_qid ON attempt_logs(qid);
      CREATE INDEX IF NOT EXISTS idx_attempt_logs_created ON attempt_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS wrong_book (
        qid TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS bookmarks (
        qid TEXT PRIMARY KEY,
        added_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS notes (
        qid TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS flashcard_records (
        fc_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        review_count INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_stats (
        day_key TEXT PRIMARY KEY,
        practiced_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS app_kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mock_attempts (
        id TEXT PRIMARY KEY,
        bank_id TEXT NOT NULL,
        title TEXT NOT NULL,
        qids TEXT NOT NULL,
        answers TEXT NOT NULL,
        elapsed_sec INTEGER NOT NULL DEFAULT 0,
        duration_sec INTEGER NOT NULL DEFAULT 0,
        correct_count INTEGER NOT NULL DEFAULT 0,
        objective_count INTEGER NOT NULL DEFAULT 0,
        score REAL NOT NULL DEFAULT 0,
        max_score REAL NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_mock_attempts_bank_created
        ON mock_attempts(bank_id, created_at DESC);
    `);
  }

  runTransaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }
}
