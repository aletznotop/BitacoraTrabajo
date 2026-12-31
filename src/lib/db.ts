import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { stripTrailingSlashes } from "./utils";

const DEFAULT_DB_PATH = path.join(process.cwd(), "data", "bitacora.db");

declare global {
  var __bitacoraDb: DatabaseSync | undefined;
}

function resolveDbPath(): string {
  const envPath = process.env.BITACORA_DB_PATH?.trim();
  if (!envPath) return DEFAULT_DB_PATH;
  return path.isAbsolute(envPath)
    ? envPath
    : path.resolve(process.cwd(), envPath);
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS journal_entries (
      id TEXT PRIMARY KEY,
      entry_date TEXT NOT NULL,
      entry_time TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('daily', 'meeting', 'express_call', 'idea')),
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      participants TEXT NOT NULL DEFAULT '',
      duration_minutes INTEGER NULL,
      action_items TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      ai_summary TEXT NOT NULL DEFAULT '',
      ai_status TEXT NOT NULL DEFAULT 'none' CHECK (ai_status IN ('none', 'pending', 'done', 'skipped', 'error')),
      ai_model TEXT NOT NULL DEFAULT '',
      ai_error TEXT NULL,
      ai_generated_at TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_journal_entries_date
      ON journal_entries(entry_date DESC, entry_time DESC);
    CREATE INDEX IF NOT EXISTS idx_journal_entries_category
      ON journal_entries(category);

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      tags TEXT NOT NULL DEFAULT '[]',
      source_entry_id TEXT NULL REFERENCES journal_entries(id) ON DELETE SET NULL,
      completed_at TEXT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_status_due
      ON tasks(status, due_date ASC);
    CREATE INDEX IF NOT EXISTS idx_tasks_due_date
      ON tasks(due_date ASC);

    CREATE TABLE IF NOT EXISTS weekly_summaries (
      id TEXT PRIMARY KEY,
      week_start TEXT NOT NULL,
      week_end TEXT NOT NULL,
      title TEXT NOT NULL,
      summary_markdown TEXT NOT NULL,
      model TEXT NOT NULL,
      trigger_source TEXT NOT NULL CHECK (trigger_source IN ('cron', 'manual')),
      status TEXT NOT NULL CHECK (status IN ('success', 'error')),
      error_message TEXT NULL,
      stats_json TEXT NOT NULL DEFAULT '{}',
      duration_ms INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_weekly_summaries_created
      ON weekly_summaries(created_at DESC);

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      actor TEXT NOT NULL CHECK (actor IN ('web', 'cron', 'telegram', 'system')),
      entity_type TEXT NOT NULL CHECK (entity_type IN ('task', 'entry', 'summary', 'settings', 'telegram', 'report', 'system')),
      entity_id TEXT NULL,
      action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'complete', 'reopen', 'generate', 'notify', 'export', 'seed', 'error')),
      title TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT ''
    );

    CREATE INDEX IF NOT EXISTS idx_activity_logs_created
      ON activity_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_activity_logs_entity
      ON activity_logs(entity_type, action);

    CREATE TABLE IF NOT EXISTS app_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      ollama_base_url TEXT NOT NULL DEFAULT 'http://localhost:11434',
      ollama_model TEXT NOT NULL DEFAULT 'llama3.2',
      custom_prompt TEXT NOT NULL DEFAULT '',
      cron_enabled INTEGER NOT NULL DEFAULT 1,
      cron_day_of_week INTEGER NOT NULL DEFAULT 5,
      cron_hour INTEGER NOT NULL DEFAULT 18,
      cron_minute INTEGER NOT NULL DEFAULT 0,
      cron_timezone TEXT NOT NULL DEFAULT '',
      last_cron_run_at TEXT NULL,
      last_cron_status TEXT NULL,
      telegram_enabled INTEGER NOT NULL DEFAULT 0,
      telegram_bot_token TEXT NOT NULL DEFAULT '',
      telegram_chat_id TEXT NOT NULL DEFAULT '',
      telegram_notify_expiring INTEGER NOT NULL DEFAULT 1,
      telegram_expiring_days INTEGER NOT NULL DEFAULT 2,
      telegram_daily_hour INTEGER NOT NULL DEFAULT 9,
      telegram_daily_minute INTEGER NOT NULL DEFAULT 0,
      telegram_notify_summary INTEGER NOT NULL DEFAULT 1,
      telegram_bot_commands_enabled INTEGER NOT NULL DEFAULT 1,
      telegram_app_url TEXT NOT NULL DEFAULT '',
      last_telegram_notify_at TEXT NULL,
      last_telegram_status TEXT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Safe idempotent column migrations for existing databases
  const existingCols = new Set(
    (
      db.prepare("PRAGMA table_info(app_settings)").all() as Array<{
        name: string;
      }>
    ).map((c) => c.name)
  );

  const telegramMigrations: Array<[string, string]> = [
    ["telegram_enabled", "INTEGER NOT NULL DEFAULT 0"],
    ["telegram_bot_token", "TEXT NOT NULL DEFAULT ''"],
    ["telegram_chat_id", "TEXT NOT NULL DEFAULT ''"],
    ["telegram_notify_expiring", "INTEGER NOT NULL DEFAULT 1"],
    ["telegram_expiring_days", "INTEGER NOT NULL DEFAULT 2"],
    ["telegram_daily_hour", "INTEGER NOT NULL DEFAULT 9"],
    ["telegram_daily_minute", "INTEGER NOT NULL DEFAULT 0"],
    ["telegram_notify_summary", "INTEGER NOT NULL DEFAULT 1"],
    ["telegram_bot_commands_enabled", "INTEGER NOT NULL DEFAULT 1"],
    ["telegram_app_url", "TEXT NOT NULL DEFAULT ''"],
    ["last_telegram_notify_at", "TEXT NULL"],
    ["last_telegram_status", "TEXT NULL"],
  ];

  for (const [col, def] of telegramMigrations) {
    if (!existingCols.has(col)) {
      db.exec(`ALTER TABLE app_settings ADD COLUMN ${col} ${def}`);
    }
  }

  // Safe idempotent column migrations for journal_entries AI summary fields
  const existingEntryCols = new Set(
    (
      db.prepare("PRAGMA table_info(journal_entries)").all() as Array<{
        name: string;
      }>
    ).map((c) => c.name)
  );

  const entryAiMigrations: Array<[string, string]> = [
    ["ai_summary", "TEXT NOT NULL DEFAULT ''"],
    ["ai_status", "TEXT NOT NULL DEFAULT 'none'"],
    ["ai_model", "TEXT NOT NULL DEFAULT ''"],
    ["ai_error", "TEXT NULL"],
    ["ai_generated_at", "TEXT NULL"],
  ];

  for (const [col, def] of entryAiMigrations) {
    if (!existingEntryCols.has(col)) {
      db.exec(`ALTER TABLE journal_entries ADD COLUMN ${col} ${def}`);
    }
  }

  const now = new Date().toISOString();
  const defaultOllamaUrl =
    process.env.OLLAMA_BASE_URL?.trim() || "http://localhost:11434";
  const defaultOllamaModel =
    process.env.OLLAMA_DEFAULT_MODEL?.trim() || "llama3.2";
  const defaultTimezone = process.env.TZ?.trim() || "";
  const defaultTelegramAppUrl = process.env.TELEGRAM_APP_URL
    ? stripTrailingSlashes(process.env.TELEGRAM_APP_URL)
    : "";

  db.prepare(
    `
    INSERT OR IGNORE INTO app_settings (
      id,
      ollama_base_url,
      ollama_model,
      custom_prompt,
      cron_enabled,
      cron_day_of_week,
      cron_hour,
      cron_minute,
      cron_timezone,
      telegram_app_url,
      updated_at
    ) VALUES (1, ?, ?, '', 1, 5, 18, 0, ?, ?, ?)
  `
  ).run(
    defaultOllamaUrl,
    defaultOllamaModel,
    defaultTimezone,
    defaultTelegramAppUrl,
    now
  );

  // If running inside Docker and settings still point to localhost, auto-update to configured Docker host URL
  if (
    process.env.DOCKER_RUNTIME === "1" &&
    defaultOllamaUrl !== "http://localhost:11434"
  ) {
    db.prepare(
      `
      UPDATE app_settings
      SET ollama_base_url = ?, updated_at = ?
      WHERE id = 1 AND ollama_base_url IN ('http://localhost:11434', 'http://127.0.0.1:11434')
    `
    ).run(defaultOllamaUrl, now);
  }

  // If TELEGRAM_APP_URL is configured (e.g. Tailscale URL) and DB is blank or points to localhost/LAN IP, update it
  if (defaultTelegramAppUrl) {
    const currentRow = db
      .prepare("SELECT telegram_app_url FROM app_settings WHERE id = 1")
      .get() as { telegram_app_url?: string } | undefined;
    const savedUrl = (currentRow?.telegram_app_url ?? "").trim();
    const isLocalOrLan =
      !savedUrl ||
      /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
        savedUrl
      );
    if (isLocalOrLan) {
      db.prepare(
        `UPDATE app_settings SET telegram_app_url = ?, updated_at = ? WHERE id = 1`
      ).run(defaultTelegramAppUrl, now);
    }
  }
}

export function getDb(): DatabaseSync {
  if (globalThis.__bitacoraDb) {
    return globalThis.__bitacoraDb;
  }

  const dbPath = resolveDbPath();
  if (dbPath !== ":memory:") {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const db = new DatabaseSync(dbPath);
  initializeSchema(db);
  globalThis.__bitacoraDb = db;
  return db;
}

export function resetDbForTests(customPath = ":memory:"): DatabaseSync {
  if (globalThis.__bitacoraDb) {
    try {
      globalThis.__bitacoraDb.close();
    } catch {
      // ignore
    }
    globalThis.__bitacoraDb = undefined;
  }
  const db = new DatabaseSync(customPath);
  initializeSchema(db);
  globalThis.__bitacoraDb = db;
  return db;
}
