import { z } from "zod";

export const TASK_STATUSES = ["pending", "in_progress", "completed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const ENTRY_CATEGORIES = [
  "daily",
  "meeting",
  "express_call",
  "idea",
] as const;
export type EntryCategory = (typeof ENTRY_CATEGORIES)[number];

export const ACTIVITY_ACTORS = ["web", "cron", "telegram", "system"] as const;
export type ActivityActor = (typeof ACTIVITY_ACTORS)[number];

export const ACTIVITY_ENTITY_TYPES = [
  "task",
  "entry",
  "summary",
  "settings",
  "telegram",
  "report",
  "system",
] as const;
export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPES)[number];

export const ACTIVITY_ACTIONS = [
  "create",
  "update",
  "delete",
  "complete",
  "reopen",
  "generate",
  "notify",
  "export",
  "seed",
  "error",
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export interface ActivityLog {
  id: string;
  createdAt: string;
  actor: ActivityActor;
  entityType: ActivityEntityType;
  entityId: string | null;
  action: ActivityAction;
  title: string;
  details: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[];
  sourceEntryId: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const ENTRY_AI_STATUSES = [
  "none",
  "pending",
  "done",
  "skipped",
  "error",
] as const;
export type EntryAiStatus = (typeof ENTRY_AI_STATUSES)[number];

export interface JournalEntry {
  id: string;
  entryDate: string; // YYYY-MM-DD
  entryTime: string; // HH:mm
  category: EntryCategory;
  title: string;
  content: string;
  participants: string;
  durationMinutes: number | null;
  actionItems: string;
  tags: string[];
  aiSummary: string;
  aiStatus: EntryAiStatus;
  aiModel: string;
  aiError: string | null;
  aiGeneratedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SummaryStats {
  tasksCompleted: number;
  tasksInProgress: number;
  tasksPending: number;
  tasksOverdue: number;
  entriesTotal: number;
  dailyNotes: number;
  meetings: number;
  expressCalls: number;
  ideas: number;
}

export interface WeeklySummary {
  id: string;
  weekStart: string; // YYYY-MM-DD
  weekEnd: string; // YYYY-MM-DD
  title: string;
  summaryMarkdown: string;
  model: string;
  triggerSource: "cron" | "manual";
  status: "success" | "error";
  errorMessage: string | null;
  stats: SummaryStats;
  durationMs: number;
  createdAt: string;
}

export interface AppSettings {
  ollamaBaseUrl: string;
  ollamaModel: string;
  customPrompt: string;
  cronEnabled: boolean;
  cronDayOfWeek: number; // 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat
  cronHour: number; // 0-23
  cronMinute: number; // 0-59
  cronTimezone: string;
  lastCronRunAt: string | null;
  lastCronStatus: string | null;
  telegramEnabled: boolean;
  telegramBotToken: string;
  telegramChatId: string;
  telegramNotifyExpiring: boolean;
  telegramExpiringDays: number; // 0-14 days ahead
  telegramDailyHour: number; // 0-23
  telegramDailyMinute: number; // 0-59
  telegramNotifySummary: boolean;
  telegramBotCommandsEnabled: boolean;
  telegramAppUrl: string;
  lastTelegramNotifyAt: string | null;
  lastTelegramStatus: string | null;
  updatedAt: string;
}

export interface DashboardOverview {
  today: string;
  weekStart: string;
  weekEnd: string;
  counts: {
    pending: number;
    inProgress: number;
    completedThisWeek: number;
    completedTotal: number;
    overdue: number;
    dueToday: number;
    entriesThisWeek: number;
    meetingsThisWeek: number;
    expressCallsThisWeek: number;
    summariesTotal: number;
  };
  urgentTasks: Task[];
  recentEntries: JournalEntry[];
  latestSummary: WeeklySummary | null;
  settings: AppSettings;
  nextCronRunIso: string | null;
}

// --- Zod Validation Schemas ---

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^\d{2}:\d{2}$/;

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "El título es obligatorio").max(180),
  description: z.string().trim().max(4000).optional().default(""),
  dueDate: z
    .string()
    .regex(dateRegex, "La fecha debe tener formato YYYY-MM-DD"),
  status: z.enum(TASK_STATUSES).optional().default("pending"),
  priority: z.enum(TASK_PRIORITIES).optional().default("medium"),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
  sourceEntryId: z.string().uuid().nullable().optional().default(null),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(4000).optional(),
  dueDate: z.string().regex(dateRegex).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
});

export const createEntrySchema = z.object({
  entryDate: z
    .string()
    .regex(dateRegex, "La fecha debe tener formato YYYY-MM-DD"),
  entryTime: z
    .string()
    .regex(timeRegex, "La hora debe tener formato HH:mm")
    .optional(),
  category: z.enum(ENTRY_CATEGORIES).default("daily"),
  title: z.string().trim().min(1, "El título es obligatorio").max(180),
  content: z.string().trim().min(1, "El contenido es obligatorio").max(12000),
  participants: z.string().trim().max(500).optional().default(""),
  durationMinutes: z
    .number()
    .int()
    .min(1)
    .max(600)
    .nullable()
    .optional()
    .default(null),
  actionItems: z.string().trim().max(4000).optional().default(""),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional().default([]),
});

export const updateEntrySchema = z.object({
  entryDate: z.string().regex(dateRegex).optional(),
  entryTime: z.string().regex(timeRegex).optional(),
  category: z.enum(ENTRY_CATEGORIES).optional(),
  title: z.string().trim().min(1).max(180).optional(),
  content: z.string().trim().min(1).max(12000).optional(),
  participants: z.string().trim().max(500).optional(),
  durationMinutes: z.number().int().min(1).max(600).nullable().optional(),
  actionItems: z.string().trim().max(4000).optional(),
  tags: z.array(z.string().trim().min(1).max(32)).max(10).optional(),
  aiSummary: z.string().trim().max(12000).optional(),
});

export const generateSummarySchema = z.object({
  weekStart: z.string().regex(dateRegex).optional(),
  weekEnd: z.string().regex(dateRegex).optional(),
  model: z.string().trim().min(1).max(120).optional(),
  triggerSource: z.enum(["manual", "cron"]).optional().default("manual"),
});

export const updateSettingsSchema = z.object({
  ollamaBaseUrl: z
    .string()
    .trim()
    .url("Debe ser una URL válida (ej. http://localhost:11434)")
    .optional(),
  ollamaModel: z.string().trim().min(1).max(120).optional(),
  customPrompt: z.string().trim().max(2000).optional(),
  cronEnabled: z.boolean().optional(),
  cronDayOfWeek: z.number().int().min(0).max(6).optional(),
  cronHour: z.number().int().min(0).max(23).optional(),
  cronMinute: z.number().int().min(0).max(59).optional(),
  cronTimezone: z.string().trim().max(80).optional(),
  telegramEnabled: z.boolean().optional(),
  telegramBotToken: z.string().trim().max(200).optional(),
  telegramChatId: z.string().trim().max(64).optional(),
  telegramNotifyExpiring: z.boolean().optional(),
  telegramExpiringDays: z.number().int().min(0).max(14).optional(),
  telegramDailyHour: z.number().int().min(0).max(23).optional(),
  telegramDailyMinute: z.number().int().min(0).max(59).optional(),
  telegramNotifySummary: z.boolean().optional(),
  telegramBotCommandsEnabled: z.boolean().optional(),
  telegramAppUrl: z.string().trim().max(300).optional(),
});
