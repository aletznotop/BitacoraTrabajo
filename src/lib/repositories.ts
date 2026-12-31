import crypto from "node:crypto";
import { getDb } from "./db";
import {
  computeNextWeeklyRun,
  formatLocalDate,
  formatLocalTime,
  getWeekRange,
} from "./date-utils";
import { stripTrailingSlashes } from "./utils";
import type {
  ActivityAction,
  ActivityActor,
  ActivityEntityType,
  ActivityLog,
  AppSettings,
  DashboardOverview,
  EntryAiStatus,
  EntryCategory,
  JournalEntry,
  SummaryStats,
  Task,
  TaskPriority,
  TaskStatus,
  WeeklySummary,
} from "./types";

type RawRow = Record<string, unknown>;

function parseJsonArray(raw: unknown): string[] {
  if (typeof raw !== "string") return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === "string")
      : [];
  } catch {
    return [];
  }
}

function parseSummaryStats(raw: unknown): SummaryStats {
  const empty: SummaryStats = {
    tasksCompleted: 0,
    tasksInProgress: 0,
    tasksPending: 0,
    tasksOverdue: 0,
    entriesTotal: 0,
    dailyNotes: 0,
    meetings: 0,
    expressCalls: 0,
    ideas: 0,
  };
  if (typeof raw !== "string") return empty;
  try {
    return { ...empty, ...JSON.parse(raw) };
  } catch {
    return empty;
  }
}

function mapTask(row: RawRow): Task {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ""),
    dueDate: String(row.due_date),
    status: row.status as TaskStatus,
    priority: row.priority as TaskPriority,
    tags: parseJsonArray(row.tags),
    sourceEntryId:
      row.source_entry_id != null ? String(row.source_entry_id) : null,
    completedAt: row.completed_at != null ? String(row.completed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapEntry(row: RawRow): JournalEntry {
  return {
    id: String(row.id),
    entryDate: String(row.entry_date),
    entryTime: String(row.entry_time),
    category: row.category as EntryCategory,
    title: String(row.title),
    content: String(row.content),
    participants: String(row.participants ?? ""),
    durationMinutes:
      typeof row.duration_minutes === "number" ? row.duration_minutes : null,
    actionItems: String(row.action_items ?? ""),
    tags: parseJsonArray(row.tags),
    aiSummary: String(row.ai_summary ?? ""),
    aiStatus: (row.ai_status as EntryAiStatus) || "none",
    aiModel: String(row.ai_model ?? ""),
    aiError: row.ai_error != null ? String(row.ai_error) : null,
    aiGeneratedAt:
      row.ai_generated_at != null ? String(row.ai_generated_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapSummary(row: RawRow): WeeklySummary {
  return {
    id: String(row.id),
    weekStart: String(row.week_start),
    weekEnd: String(row.week_end),
    title: String(row.title),
    summaryMarkdown: String(row.summary_markdown),
    model: String(row.model),
    triggerSource: row.trigger_source as "cron" | "manual",
    status: row.status as "success" | "error",
    errorMessage:
      row.error_message != null ? String(row.error_message) : null,
    stats: parseSummaryStats(row.stats_json),
    durationMs: Number(row.duration_ms ?? 0),
    createdAt: String(row.created_at),
  };
}

function mapSettings(row: RawRow): AppSettings {
  return {
    ollamaBaseUrl: String(row.ollama_base_url),
    ollamaModel: String(row.ollama_model),
    customPrompt: String(row.custom_prompt ?? ""),
    cronEnabled: Number(row.cron_enabled) === 1,
    cronDayOfWeek: Number(row.cron_day_of_week),
    cronHour: Number(row.cron_hour),
    cronMinute: Number(row.cron_minute),
    cronTimezone: String(row.cron_timezone ?? ""),
    lastCronRunAt:
      row.last_cron_run_at != null ? String(row.last_cron_run_at) : null,
    lastCronStatus:
      row.last_cron_status != null ? String(row.last_cron_status) : null,
    telegramEnabled: Number(row.telegram_enabled ?? 0) === 1,
    telegramBotToken: String(row.telegram_bot_token ?? ""),
    telegramChatId: String(row.telegram_chat_id ?? ""),
    telegramNotifyExpiring: Number(row.telegram_notify_expiring ?? 1) === 1,
    telegramExpiringDays: Number(row.telegram_expiring_days ?? 2),
    telegramDailyHour: Number(row.telegram_daily_hour ?? 9),
    telegramDailyMinute: Number(row.telegram_daily_minute ?? 0),
    telegramNotifySummary: Number(row.telegram_notify_summary ?? 1) === 1,
    telegramBotCommandsEnabled:
      Number(row.telegram_bot_commands_enabled ?? 1) === 1,
    telegramAppUrl: String(row.telegram_app_url ?? ""),
    lastTelegramNotifyAt:
      row.last_telegram_notify_at != null
        ? String(row.last_telegram_notify_at)
        : null,
    lastTelegramStatus:
      row.last_telegram_status != null
        ? String(row.last_telegram_status)
        : null,
    updatedAt: String(row.updated_at),
  };
}

function mapActivityLog(row: RawRow): ActivityLog {
  return {
    id: String(row.id),
    createdAt: String(row.created_at),
    actor: row.actor as ActivityActor,
    entityType: row.entity_type as ActivityEntityType,
    entityId: row.entity_id != null ? String(row.entity_id) : null,
    action: row.action as ActivityAction,
    title: String(row.title),
    details: String(row.details ?? ""),
  };
}

// ============================================================================
// ACTIVITY LOGS REPOSITORY
// ============================================================================

export function logActivity(input: {
  actor?: ActivityActor;
  entityType: ActivityEntityType;
  entityId?: string | null;
  action: ActivityAction;
  title: string;
  details?: string;
}): ActivityLog | null {
  try {
    const db = getDb();
    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const actor = input.actor ?? "web";

    db.prepare(
      `
      INSERT INTO activity_logs (
        id, created_at, actor, entity_type, entity_id, action, title, details
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `
    ).run(
      id,
      nowIso,
      actor,
      input.entityType,
      input.entityId ?? null,
      input.action,
      input.title.trim().slice(0, 240),
      (input.details ?? "").trim().slice(0, 1000)
    );

    const row = db
      .prepare("SELECT * FROM activity_logs WHERE id = ?")
      .get(id) as RawRow | undefined;
    return row ? mapActivityLog(row) : null;
  } catch (err) {
    console.error("[Bitácora Log] Error registrando movimiento:", err);
    return null;
  }
}

export interface ListActivityLogsFilter {
  actor?: ActivityActor | "all";
  entityType?: ActivityEntityType | "all";
  action?: ActivityAction | "all";
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  search?: string;
  limit?: number;
}

export function listActivityLogs(
  filter: ListActivityLogsFilter = {}
): ActivityLog[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number | null)[] = [];

  if (filter.actor && filter.actor !== "all") {
    clauses.push("actor = ?");
    params.push(filter.actor);
  }
  if (filter.entityType && filter.entityType !== "all") {
    clauses.push("entity_type = ?");
    params.push(filter.entityType);
  }
  if (filter.action && filter.action !== "all") {
    clauses.push("action = ?");
    params.push(filter.action);
  }
  if (filter.dateFrom) {
    clauses.push("substr(created_at, 1, 10) >= ?");
    params.push(filter.dateFrom);
  }
  if (filter.dateTo) {
    clauses.push("substr(created_at, 1, 10) <= ?");
    params.push(filter.dateTo);
  }
  if (filter.search?.trim()) {
    const q = `%${filter.search.trim()}%`;
    clauses.push("(title LIKE ? OR details LIKE ?)");
    params.push(q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const limit = Math.min(5000, Math.max(1, filter.limit ?? 300));

  const rows = db
    .prepare(
      `
      SELECT * FROM activity_logs
      ${where}
      ORDER BY created_at DESC
      LIMIT ?
    `
    )
    .all(...params, limit) as RawRow[];

  return rows.map(mapActivityLog);
}

// ============================================================================
// TASKS REPOSITORY
// ============================================================================

export interface ListTasksFilter {
  status?: TaskStatus | "all" | "active";
  priority?: TaskPriority | "all";
  search?: string;
}

export function listTasks(filter: ListTasksFilter = {}): Task[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number | null)[] = [];

  if (filter.status && filter.status !== "all") {
    if (filter.status === "active") {
      clauses.push("status IN ('pending', 'in_progress')");
    } else {
      clauses.push("status = ?");
      params.push(filter.status);
    }
  }

  if (filter.priority && filter.priority !== "all") {
    clauses.push("priority = ?");
    params.push(filter.priority);
  }

  if (filter.search?.trim()) {
    const q = `%${filter.search.trim()}%`;
    clauses.push("(title LIKE ? OR description LIKE ? OR tags LIKE ?)");
    params.push(q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const sql = `
    SELECT * FROM tasks
    ${where}
    ORDER BY
      CASE status WHEN 'completed' THEN 1 ELSE 0 END ASC,
      due_date ASC,
      CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
      created_at DESC
  `;

  const rows = db.prepare(sql).all(...params) as RawRow[];
  return rows.map(mapTask);
}

export function getTaskById(id: string): Task | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM tasks WHERE id = ?")
    .get(id) as RawRow | undefined;
  return row ? mapTask(row) : null;
}

export function createTask(input: {
  title: string;
  description?: string;
  dueDate: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  tags?: string[];
  sourceEntryId?: string | null;
  actor?: ActivityActor;
}): Task {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const status = input.status ?? "pending";
  const completedAt = status === "completed" ? now : null;

  db.prepare(
    `
    INSERT INTO tasks (
      id, title, description, due_date, status, priority, tags,
      source_entry_id, completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    input.title.trim(),
    (input.description ?? "").trim(),
    input.dueDate,
    status,
    input.priority ?? "medium",
    JSON.stringify(input.tags ?? []),
    input.sourceEntryId ?? null,
    completedAt,
    now,
    now
  );

  const created = getTaskById(id)!;
  logActivity({
    actor: input.actor ?? "web",
    entityType: "task",
    entityId: created.id,
    action: "create",
    title: `Tarea creada: ${created.title}`,
    details: `Fecha límite: ${created.dueDate} | Prioridad: ${created.priority} | Estado: ${created.status}`,
  });
  return created;
}

export function updateTask(
  id: string,
  patch: {
    title?: string;
    description?: string;
    dueDate?: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    tags?: string[];
  },
  actor: ActivityActor = "web"
): Task | null {
  const existing = getTaskById(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date().toISOString();
  const nextStatus = patch.status ?? existing.status;

  let completedAt = existing.completedAt;
  if (nextStatus === "completed" && existing.status !== "completed") {
    completedAt = now;
  } else if (nextStatus !== "completed") {
    completedAt = null;
  }

  db.prepare(
    `
    UPDATE tasks SET
      title = ?,
      description = ?,
      due_date = ?,
      status = ?,
      priority = ?,
      tags = ?,
      completed_at = ?,
      updated_at = ?
    WHERE id = ?
  `
  ).run(
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.description !== undefined
      ? patch.description.trim()
      : existing.description,
    patch.dueDate ?? existing.dueDate,
    nextStatus,
    patch.priority ?? existing.priority,
    JSON.stringify(patch.tags ?? existing.tags),
    completedAt,
    now,
    id
  );

  const updated = getTaskById(id)!;
  const action: ActivityAction =
    nextStatus === "completed" && existing.status !== "completed"
      ? "complete"
      : existing.status === "completed" && nextStatus !== "completed"
        ? "reopen"
        : "update";
  const changes: string[] = [];
  if (existing.status !== updated.status) {
    changes.push(`Estado: ${existing.status} -> ${updated.status}`);
  }
  if (existing.priority !== updated.priority) {
    changes.push(`Prioridad: ${existing.priority} -> ${updated.priority}`);
  }
  if (existing.dueDate !== updated.dueDate) {
    changes.push(`Fecha: ${existing.dueDate} -> ${updated.dueDate}`);
  }
  if (existing.title !== updated.title) {
    changes.push(`Título actualizado`);
  }
  logActivity({
    actor,
    entityType: "task",
    entityId: updated.id,
    action,
    title:
      action === "complete"
        ? `Tarea completada: ${updated.title}`
        : action === "reopen"
          ? `Tarea reabierta: ${updated.title}`
          : `Tarea actualizada: ${updated.title}`,
    details: changes.join(" | ") || "Detalles de tarea actualizados",
  });

  return updated;
}

export function deleteTask(id: string, actor: ActivityActor = "web"): boolean {
  const existing = getTaskById(id);
  const db = getDb();
  const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  const removed = Number(result.changes) > 0;
  if (removed && existing) {
    logActivity({
      actor,
      entityType: "task",
      entityId: id,
      action: "delete",
      title: `Tarea eliminada: ${existing.title}`,
      details: `Fecha límite: ${existing.dueDate} | Estado previo: ${existing.status}`,
    });
  }
  return removed;
}

// ============================================================================
// JOURNAL ENTRIES REPOSITORY
// ============================================================================

export interface ListEntriesFilter {
  category?: EntryCategory | "all";
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  limit?: number;
}

export function listEntries(filter: ListEntriesFilter = {}): JournalEntry[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number | null)[] = [];

  if (filter.category && filter.category !== "all") {
    clauses.push("category = ?");
    params.push(filter.category);
  }

  if (filter.dateFrom) {
    clauses.push("entry_date >= ?");
    params.push(filter.dateFrom);
  }

  if (filter.dateTo) {
    clauses.push("entry_date <= ?");
    params.push(filter.dateTo);
  }

  if (filter.search?.trim()) {
    const q = `%${filter.search.trim()}%`;
    clauses.push(
      "(title LIKE ? OR content LIKE ? OR participants LIKE ? OR action_items LIKE ? OR tags LIKE ?)"
    );
    params.push(q, q, q, q, q);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const limitClause = filter.limit ? `LIMIT ${Math.max(1, filter.limit)}` : "";

  const rows = db
    .prepare(
      `
      SELECT * FROM journal_entries
      ${where}
      ORDER BY entry_date DESC, entry_time DESC, created_at DESC
      ${limitClause}
    `
    )
    .all(...params) as RawRow[];

  return rows.map(mapEntry);
}

export function getEntryById(id: string): JournalEntry | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM journal_entries WHERE id = ?")
    .get(id) as RawRow | undefined;
  return row ? mapEntry(row) : null;
}

export function createEntry(input: {
  entryDate: string;
  entryTime?: string;
  category: EntryCategory;
  title: string;
  content: string;
  participants?: string;
  durationMinutes?: number | null;
  actionItems?: string;
  tags?: string[];
  actor?: ActivityActor;
  aiStatus?: EntryAiStatus;
  aiError?: string | null;
}): JournalEntry {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date();
  const nowIso = now.toISOString();
  const initialAiStatus: EntryAiStatus = input.aiStatus ?? "none";
  const initialAiError: string | null = input.aiError ?? null;

  db.prepare(
    `
    INSERT INTO journal_entries (
      id, entry_date, entry_time, category, title, content,
      participants, duration_minutes, action_items, tags,
      ai_summary, ai_status, ai_model, ai_error, ai_generated_at,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, '', ?, NULL, ?, ?)
  `
  ).run(
    id,
    input.entryDate,
    input.entryTime || formatLocalTime(now),
    input.category,
    input.title.trim(),
    input.content.trim(),
    (input.participants ?? "").trim(),
    input.durationMinutes ?? null,
    (input.actionItems ?? "").trim(),
    JSON.stringify(input.tags ?? []),
    initialAiStatus,
    initialAiError,
    nowIso,
    nowIso
  );

  const created = getEntryById(id)!;
  logActivity({
    actor: input.actor ?? "web",
    entityType: "entry",
    entityId: created.id,
    action: "create",
    title: `Anotación registrada (${created.category}): ${created.title}`,
    details: `Fecha: ${created.entryDate} ${created.entryTime}${created.participants ? ` | Participantes: ${created.participants}` : ""}`,
  });
  return created;
}

export function saveEntryAiResult(
  id: string,
  result: {
    status: "pending" | "done" | "skipped" | "error";
    summary?: string;
    model?: string;
    error?: string | null;
  }
): JournalEntry | null {
  const existing = getEntryById(id);
  if (!existing) return null;

  const db = getDb();
  const nowIso = new Date().toISOString();

  db.prepare(
    `
    UPDATE journal_entries SET
      ai_summary = ?,
      ai_status = ?,
      ai_model = ?,
      ai_error = ?,
      ai_generated_at = ?,
      updated_at = ?
    WHERE id = ?
  `
  ).run(
    result.summary !== undefined ? result.summary.trim() : existing.aiSummary,
    result.status,
    result.model ?? existing.aiModel,
    result.error !== undefined ? result.error : null,
    result.status === "done" ? nowIso : existing.aiGeneratedAt,
    nowIso,
    id
  );

  return getEntryById(id);
}

export function updateEntry(
  id: string,
  patch: {
    entryDate?: string;
    entryTime?: string;
    category?: EntryCategory;
    title?: string;
    content?: string;
    participants?: string;
    durationMinutes?: number | null;
    actionItems?: string;
    tags?: string[];
    aiSummary?: string;
  },
  actor: ActivityActor = "web"
): JournalEntry | null {
  const existing = getEntryById(id);
  if (!existing) return null;

  const db = getDb();
  const nowIso = new Date().toISOString();

  db.prepare(
    `
    UPDATE journal_entries SET
      entry_date = ?,
      entry_time = ?,
      category = ?,
      title = ?,
      content = ?,
      participants = ?,
      duration_minutes = ?,
      action_items = ?,
      tags = ?,
      ai_summary = ?,
      updated_at = ?
    WHERE id = ?
  `
  ).run(
    patch.entryDate ?? existing.entryDate,
    patch.entryTime ?? existing.entryTime,
    patch.category ?? existing.category,
    patch.title !== undefined ? patch.title.trim() : existing.title,
    patch.content !== undefined ? patch.content.trim() : existing.content,
    patch.participants !== undefined
      ? patch.participants.trim()
      : existing.participants,
    patch.durationMinutes !== undefined
      ? patch.durationMinutes
      : existing.durationMinutes,
    patch.actionItems !== undefined
      ? patch.actionItems.trim()
      : existing.actionItems,
    JSON.stringify(patch.tags ?? existing.tags),
    patch.aiSummary !== undefined ? patch.aiSummary.trim() : existing.aiSummary,
    nowIso,
    id
  );

  const updated = getEntryById(id)!;
  logActivity({
    actor,
    entityType: "entry",
    entityId: updated.id,
    action: "update",
    title: `Anotación editada: ${updated.title}`,
    details: `Categoría: ${updated.category} | Fecha: ${updated.entryDate} ${updated.entryTime}`,
  });
  return updated;
}

export function deleteEntry(id: string, actor: ActivityActor = "web"): boolean {
  const existing = getEntryById(id);
  const db = getDb();
  const result = db.prepare("DELETE FROM journal_entries WHERE id = ?").run(id);
  const removed = Number(result.changes) > 0;
  if (removed && existing) {
    logActivity({
      actor,
      entityType: "entry",
      entityId: id,
      action: "delete",
      title: `Anotación eliminada: ${existing.title}`,
      details: `Categoría: ${existing.category} | Fecha: ${existing.entryDate}`,
    });
  }
  return removed;
}

// ============================================================================
// WEEKLY SUMMARIES REPOSITORY
// ============================================================================

export function listSummaries(limit = 50): WeeklySummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT * FROM weekly_summaries ORDER BY created_at DESC LIMIT ?`
    )
    .all(limit) as RawRow[];
  return rows.map(mapSummary);
}

export function getSummaryById(id: string): WeeklySummary | null {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM weekly_summaries WHERE id = ?")
    .get(id) as RawRow | undefined;
  return row ? mapSummary(row) : null;
}

export function createSummaryRecord(input: {
  weekStart: string;
  weekEnd: string;
  title: string;
  summaryMarkdown: string;
  model: string;
  triggerSource: "cron" | "manual";
  status: "success" | "error";
  errorMessage?: string | null;
  stats: SummaryStats;
  durationMs: number;
}): WeeklySummary {
  const db = getDb();
  const id = crypto.randomUUID();
  const nowIso = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO weekly_summaries (
      id, week_start, week_end, title, summary_markdown, model,
      trigger_source, status, error_message, stats_json, duration_ms, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `
  ).run(
    id,
    input.weekStart,
    input.weekEnd,
    input.title,
    input.summaryMarkdown,
    input.model,
    input.triggerSource,
    input.status,
    input.errorMessage ?? null,
    JSON.stringify(input.stats),
    input.durationMs,
    nowIso
  );

  const created = getSummaryById(id)!;
  logActivity({
    actor: input.triggerSource === "cron" ? "cron" : "web",
    entityType: "summary",
    entityId: created.id,
    action: input.status === "success" ? "generate" : "error",
    title:
      input.status === "success"
        ? `Resumen semanal generado: ${created.title}`
        : `Error al generar resumen semanal: ${created.title}`,
    details:
      input.status === "success"
        ? `Modelo: ${created.model} | Periodo: ${created.weekStart} a ${created.weekEnd} | Duración: ${Math.round(created.durationMs / 1000)}s`
        : `Modelo: ${created.model} | Error: ${input.errorMessage ?? "Error desconocido"}`,
  });
  return created;
}

export function deleteSummary(id: string, actor: ActivityActor = "web"): boolean {
  const existing = getSummaryById(id);
  const db = getDb();
  const result = db
    .prepare("DELETE FROM weekly_summaries WHERE id = ?")
    .run(id);
  const removed = Number(result.changes) > 0;
  if (removed && existing) {
    logActivity({
      actor,
      entityType: "summary",
      entityId: id,
      action: "delete",
      title: `Resumen eliminado: ${existing.title}`,
      details: `Periodo: ${existing.weekStart} a ${existing.weekEnd} | Modelo: ${existing.model}`,
    });
  }
  return removed;
}

// ============================================================================
// SETTINGS REPOSITORY
// ============================================================================

export function getSettings(): AppSettings {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM app_settings WHERE id = 1")
    .get() as RawRow;
  return mapSettings(row);
}

export function updateSettings(patch: {
  ollamaBaseUrl?: string;
  ollamaModel?: string;
  customPrompt?: string;
  cronEnabled?: boolean;
  cronDayOfWeek?: number;
  cronHour?: number;
  cronMinute?: number;
  cronTimezone?: string;
  lastCronRunAt?: string | null;
  lastCronStatus?: string | null;
  telegramEnabled?: boolean;
  telegramBotToken?: string;
  telegramChatId?: string;
  telegramNotifyExpiring?: boolean;
  telegramExpiringDays?: number;
  telegramDailyHour?: number;
  telegramDailyMinute?: number;
  telegramNotifySummary?: boolean;
  telegramBotCommandsEnabled?: boolean;
  telegramAppUrl?: string;
  lastTelegramNotifyAt?: string | null;
  lastTelegramStatus?: string | null;
}): AppSettings {
  const existing = getSettings();
  const db = getDb();
  const nowIso = new Date().toISOString();

  db.prepare(
    `
    UPDATE app_settings SET
      ollama_base_url = ?,
      ollama_model = ?,
      custom_prompt = ?,
      cron_enabled = ?,
      cron_day_of_week = ?,
      cron_hour = ?,
      cron_minute = ?,
      cron_timezone = ?,
      last_cron_run_at = ?,
      last_cron_status = ?,
      telegram_enabled = ?,
      telegram_bot_token = ?,
      telegram_chat_id = ?,
      telegram_notify_expiring = ?,
      telegram_expiring_days = ?,
      telegram_daily_hour = ?,
      telegram_daily_minute = ?,
      telegram_notify_summary = ?,
      telegram_bot_commands_enabled = ?,
      telegram_app_url = ?,
      last_telegram_notify_at = ?,
      last_telegram_status = ?,
      updated_at = ?
    WHERE id = 1
  `
  ).run(
    patch.ollamaBaseUrl !== undefined
      ? stripTrailingSlashes(patch.ollamaBaseUrl)
      : existing.ollamaBaseUrl,
    patch.ollamaModel ?? existing.ollamaModel,
    patch.customPrompt !== undefined
      ? patch.customPrompt
      : existing.customPrompt,
    (patch.cronEnabled ?? existing.cronEnabled) ? 1 : 0,
    patch.cronDayOfWeek ?? existing.cronDayOfWeek,
    patch.cronHour ?? existing.cronHour,
    patch.cronMinute ?? existing.cronMinute,
    patch.cronTimezone !== undefined
      ? patch.cronTimezone
      : existing.cronTimezone,
    patch.lastCronRunAt !== undefined
      ? patch.lastCronRunAt
      : existing.lastCronRunAt,
    patch.lastCronStatus !== undefined
      ? patch.lastCronStatus
      : existing.lastCronStatus,
    (patch.telegramEnabled ?? existing.telegramEnabled) ? 1 : 0,
    patch.telegramBotToken !== undefined
      ? patch.telegramBotToken.trim()
      : existing.telegramBotToken,
    patch.telegramChatId !== undefined
      ? patch.telegramChatId.trim()
      : existing.telegramChatId,
    (patch.telegramNotifyExpiring ?? existing.telegramNotifyExpiring) ? 1 : 0,
    patch.telegramExpiringDays ?? existing.telegramExpiringDays,
    patch.telegramDailyHour ?? existing.telegramDailyHour,
    patch.telegramDailyMinute ?? existing.telegramDailyMinute,
    (patch.telegramNotifySummary ?? existing.telegramNotifySummary) ? 1 : 0,
    (patch.telegramBotCommandsEnabled ?? existing.telegramBotCommandsEnabled)
      ? 1
      : 0,
    patch.telegramAppUrl !== undefined
      ? patch.telegramAppUrl.trim()
      : existing.telegramAppUrl,
    patch.lastTelegramNotifyAt !== undefined
      ? patch.lastTelegramNotifyAt
      : existing.lastTelegramNotifyAt,
    patch.lastTelegramStatus !== undefined
      ? patch.lastTelegramStatus
      : existing.lastTelegramStatus,
    nowIso
  );

  const saved = getSettings();
  const isInternalStatusOnly =
    Object.keys(patch).every(
      (k) =>
        k === "lastCronRunAt" ||
        k === "lastCronStatus" ||
        k === "lastTelegramNotifyAt" ||
        k === "lastTelegramStatus"
    );

  if (!isInternalStatusOnly) {
    const safeLabels: string[] = [];
    if (patch.ollamaBaseUrl !== undefined || patch.ollamaModel !== undefined) {
      safeLabels.push(`Ollama (${saved.ollamaModel})`);
    }
    if (
      patch.cronEnabled !== undefined ||
      patch.cronDayOfWeek !== undefined ||
      patch.cronHour !== undefined
    ) {
      safeLabels.push(`Cron Semanal (${saved.cronEnabled ? "activo" : "pausado"})`);
    }
    if (
      patch.telegramEnabled !== undefined ||
      patch.telegramBotToken !== undefined ||
      patch.telegramChatId !== undefined ||
      patch.telegramNotifyExpiring !== undefined
    ) {
      safeLabels.push(
        `Telegram (${saved.telegramEnabled ? "activo" : "inactivo"})`
      );
    }
    logActivity({
      actor: "web",
      entityType: "settings",
      action: "update",
      title: "Configuración del sistema actualizada",
      details: safeLabels.join(" | ") || "Ajustes guardados",
    });
  }

  return saved;
}

export function getExpiringTasks(daysAhead = 2): {
  today: string;
  cutoffDate: string;
  overdue: Task[];
  dueToday: Task[];
  upcoming: Task[];
} {
  const now = new Date();
  const today = formatLocalDate(now);
  const cutoff = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + Math.max(0, daysAhead),
    12,
    0,
    0
  );
  const cutoffDate = formatLocalDate(cutoff);

  const activeTasks = listTasks({ status: "active" });
  const overdue = activeTasks.filter((t) => t.dueDate < today);
  const dueToday = activeTasks.filter((t) => t.dueDate === today);
  const upcoming = activeTasks.filter(
    (t) => t.dueDate > today && t.dueDate <= cutoffDate
  );

  return { today, cutoffDate, overdue, dueToday, upcoming };
}

// ============================================================================
// AGGREGATIONS FOR DASHBOARD & WEEKLY SUMMARY CONTEXT
// ============================================================================

export function getPeriodDataset(weekStart: string, weekEnd: string): {
  completedInPeriod: Task[];
  inProgressTasks: Task[];
  pendingTasks: Task[];
  overdueTasks: Task[];
  entriesInPeriod: JournalEntry[];
  stats: SummaryStats;
} {
  const today = formatLocalDate();
  const allTasks = listTasks({ status: "all" });

  const completedInPeriod = allTasks.filter((t) => {
    if (t.status !== "completed") return false;
    const completedDate = t.completedAt
      ? formatLocalDate(new Date(t.completedAt))
      : t.dueDate;
    return completedDate >= weekStart && completedDate <= weekEnd;
  });

  const inProgressTasks = allTasks.filter((t) => t.status === "in_progress");
  const pendingTasks = allTasks.filter((t) => t.status === "pending");
  const overdueTasks = allTasks.filter(
    (t) => t.status !== "completed" && t.dueDate < today
  );

  const entriesInPeriod = listEntries({ dateFrom: weekStart, dateTo: weekEnd });

  const stats: SummaryStats = {
    tasksCompleted: completedInPeriod.length,
    tasksInProgress: inProgressTasks.length,
    tasksPending: pendingTasks.length,
    tasksOverdue: overdueTasks.length,
    entriesTotal: entriesInPeriod.length,
    dailyNotes: entriesInPeriod.filter((e) => e.category === "daily").length,
    meetings: entriesInPeriod.filter((e) => e.category === "meeting").length,
    expressCalls: entriesInPeriod.filter((e) => e.category === "express_call")
      .length,
    ideas: entriesInPeriod.filter((e) => e.category === "idea").length,
  };

  return {
    completedInPeriod,
    inProgressTasks,
    pendingTasks,
    overdueTasks,
    entriesInPeriod,
    stats,
  };
}

export function getDashboardOverview(): DashboardOverview {
  const now = new Date();
  const today = formatLocalDate(now);
  const { weekStart, weekEnd } = getWeekRange(now);

  const allTasks = listTasks({ status: "all" });
  const weekEntries = listEntries({ dateFrom: weekStart, dateTo: weekEnd });
  const summaries = listSummaries(1);
  const settings = getSettings();

  const db = getDb();
  const summaryCountRow = db
    .prepare("SELECT COUNT(*) as total FROM weekly_summaries")
    .get() as RawRow;

  const pending = allTasks.filter((t) => t.status === "pending").length;
  const inProgress = allTasks.filter((t) => t.status === "in_progress").length;
  const completedTotal = allTasks.filter((t) => t.status === "completed").length;
  const completedThisWeek = allTasks.filter((t) => {
    if (t.status !== "completed") return false;
    const d = t.completedAt
      ? formatLocalDate(new Date(t.completedAt))
      : t.dueDate;
    return d >= weekStart && d <= weekEnd;
  }).length;
  const overdue = allTasks.filter(
    (t) => t.status !== "completed" && t.dueDate < today
  ).length;
  const dueToday = allTasks.filter(
    (t) => t.status !== "completed" && t.dueDate === today
  ).length;

  const urgentTasks = allTasks
    .filter((t) => t.status !== "completed")
    .slice(0, 6);

  const recentEntries = listEntries({ limit: 5 });

  const nextCronRunIso = settings.cronEnabled
    ? computeNextWeeklyRun(
        settings.cronDayOfWeek,
        settings.cronHour,
        settings.cronMinute,
        now
      ).toISOString()
    : null;

  return {
    today,
    weekStart,
    weekEnd,
    counts: {
      pending,
      inProgress,
      completedThisWeek,
      completedTotal,
      overdue,
      dueToday,
      entriesThisWeek: weekEntries.length,
      meetingsThisWeek: weekEntries.filter((e) => e.category === "meeting")
        .length,
      expressCallsThisWeek: weekEntries.filter(
        (e) => e.category === "express_call"
      ).length,
      summariesTotal: Number(summaryCountRow?.total ?? 0),
    },
    urgentTasks,
    recentEntries,
    latestSummary: summaries[0] ?? null,
    settings,
    nextCronRunIso,
  };
}

// ============================================================================
// OPTIONAL DEMO DATA SEEDER (for quick onboarding)
// ============================================================================

export function seedDemoData(): { tasksCreated: number; entriesCreated: number } {
  const now = new Date();
  const offsetDate = (daysOffset: number): string => {
    const d = new Date(now);
    d.setDate(d.getDate() + daysOffset);
    return formatLocalDate(d);
  };

  const demoEntries = [
    {
      entryDate: offsetDate(-2),
      entryTime: "09:30",
      category: "meeting" as EntryCategory,
      title: "Alineación semanal de producto e ingeniería",
      content:
        "Revisamos el roadmap del mes y priorizamos la entrega del módulo de reportes. Se acordó congelar alcance el jueves para asegurar pruebas completas.",
      participants: "Laura (PM), Carlos (Backend), Andrea (QA)",
      durationMinutes: 45,
      actionItems:
        "Enviar checklist de despliegue a QA\nValidar tiempos de respuesta en staging",
      tags: ["roadmap", "equipo"],
    },
    {
      entryDate: offsetDate(-1),
      entryTime: "11:15",
      category: "express_call" as EntryCategory,
      title: "Llamada express con cliente sobre acceso API",
      content:
        "Reportaron un error 403 intermitente al rotar tokens. Confirmamos que faltaba actualizar la cabecera de autorización en su ambiente de pruebas.",
      participants: "Miguel (Soporte Cliente)",
      durationMinutes: 12,
      actionItems: "Compartir guía actualizada de autenticación por correo",
      tags: ["cliente", "api"],
    },
    {
      entryDate: offsetDate(0),
      entryTime: "10:00",
      category: "daily" as EntryCategory,
      title: "Avance en refactorización del pipeline de datos",
      content:
        "Se redujo el tiempo de procesamiento en un 38% optimizando las consultas por lote y eliminando llamadas redundantes. Faltan pruebas de carga antes de pasar a producción.",
      participants: "",
      durationMinutes: null,
      actionItems: "Ejecutar benchmark con 50k registros mañana temprano",
      tags: ["rendimiento", "backend"],
    },
  ];

  const createdEntries = demoEntries.map((e) => createEntry(e));

  const demoTasks = [
    {
      title: "Preparar presentación de resultados semanales",
      description:
        "Consolidar métricas de entregas, bloqueos resueltos y objetivos del próximo sprint para la sesión con dirección.",
      dueDate: offsetDate(1),
      status: "in_progress" as TaskStatus,
      priority: "high" as TaskPriority,
      tags: ["reporte", "dirección"],
    },
    {
      title: "Compartir guía actualizada de autenticación API",
      description:
        "Incluir ejemplo de rotación de tokens y códigos de error frecuentes derivados de la llamada express.",
      dueDate: offsetDate(0),
      status: "pending" as TaskStatus,
      priority: "high" as TaskPriority,
      tags: ["cliente", "documentación"],
      sourceEntryId: createdEntries[1]?.id ?? null,
    },
    {
      title: "Revisar checklist de despliegue con QA",
      description:
        "Validar variables de entorno, migraciones y plan de rollback en staging antes del viernes.",
      dueDate: offsetDate(2),
      status: "pending" as TaskStatus,
      priority: "medium" as TaskPriority,
      tags: ["qa", "release"],
      sourceEntryId: createdEntries[0]?.id ?? null,
    },
    {
      title: "Optimizar consultas lentas del pipeline de datos",
      description:
        "Añadir índices compuestos y reemplazar lecturas N+1 por procesamiento por lotes.",
      dueDate: offsetDate(-1),
      status: "completed" as TaskStatus,
      priority: "high" as TaskPriority,
      tags: ["rendimiento", "backend"],
    },
  ];

  demoTasks.forEach((t) => createTask(t));

  return {
    tasksCreated: demoTasks.length,
    entriesCreated: createdEntries.length,
  };
}
