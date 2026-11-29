import { beforeEach, describe, expect, it } from "vitest";
import {
  buildCronExpression,
  computeNextWeeklyRun,
  formatCronScheduleEs,
  getWeekRange,
} from "@/lib/date-utils";
import { resetDbForTests } from "@/lib/db";
import {
  createEntry,
  createTask,
  deleteEntry,
  deleteTask,
  getDashboardOverview,
  getExpiringTasks,
  getPeriodDataset,
  getSettings,
  listEntries,
  listTasks,
  seedDemoData,
  updateEntry,
  updateSettings,
  updateTask,
} from "@/lib/repositories";
import { isThinkingModel, stripThinkingTags } from "@/lib/ollama";
import { buildWeeklySummaryPrompts } from "@/lib/summary-service";
import {
  formatExpiringTasksHtml,
  markdownToTelegramHtml,
  splitTelegramMessage,
} from "@/lib/telegram";
import { formatDurationMs } from "@/lib/utils";

describe("Bitácora — Core Repositories & Weekly Summary", () => {
  beforeEach(() => {
    resetDbForTests(":memory:");
  });

  it("creates, updates, completes, and deletes tasks", () => {
    const task = createTask({
      title: "Preparar reporte mensual",
      description: "Consolidar KPIs del mes",
      dueDate: "2026-11-30",
      priority: "high",
      tags: ["reporte", "kpi"],
    });

    expect(task.id).toBeTruthy();
    expect(task.status).toBe("pending");
    expect(task.completedAt).toBeNull();
    expect(listTasks()).toHaveLength(1);

    const completed = updateTask(task.id, { status: "completed" });
    expect(completed?.status).toBe("completed");
    expect(completed?.completedAt).not.toBeNull();

    const reopened = updateTask(task.id, { status: "in_progress" });
    expect(reopened?.status).toBe("in_progress");
    expect(reopened?.completedAt).toBeNull();

    expect(deleteTask(task.id)).toBe(true);
    expect(listTasks()).toHaveLength(0);
  });

  it("creates, filters, updates, and deletes daily journal entries", () => {
    const meeting = createEntry({
      entryDate: "2026-11-28",
      entryTime: "10:30",
      category: "meeting",
      title: "Revisión de arquitectura",
      content: "Se definió el contrato de la nueva API.",
      participants: "Ana, Roberto",
      durationMinutes: 40,
      actionItems: "Documentar endpoints",
      tags: ["arquitectura"],
    });

    createEntry({
      entryDate: "2026-11-28",
      entryTime: "14:15",
      category: "express_call",
      title: "Llamada express soporte",
      content: "Se aclaró duda de despliegue en staging.",
      participants: "Luis",
      durationMinutes: 8,
    });

    expect(listEntries()).toHaveLength(2);
    expect(listEntries({ category: "meeting" })).toHaveLength(1);
    expect(listEntries({ category: "express_call" })).toHaveLength(1);

    const updated = updateEntry(meeting.id, {
      title: "Revisión de arquitectura v2",
    });
    expect(updated?.title).toBe("Revisión de arquitectura v2");

    expect(deleteEntry(meeting.id)).toBe(true);
    expect(listEntries()).toHaveLength(1);
  });

  it("persists default Friday 18:00 cron settings and allows updates", () => {
    const defaults = getSettings();
    expect(defaults.ollamaBaseUrl).toBe("http://localhost:11434");
    expect(defaults.cronEnabled).toBe(true);
    expect(defaults.cronDayOfWeek).toBe(5);
    expect(defaults.cronHour).toBe(18);
    expect(defaults.cronMinute).toBe(0);

    const updated = updateSettings({
      ollamaBaseUrl: "http://127.0.0.1:11434/",
      ollamaModel: "qwen2.5:7b",
      cronDayOfWeek: 1,
      cronHour: 8,
      cronMinute: 30,
    });

    expect(updated.ollamaBaseUrl).toBe("http://127.0.0.1:11434");
    expect(updated.ollamaModel).toBe("qwen2.5:7b");
    expect(
      buildCronExpression(
        updated.cronDayOfWeek,
        updated.cronHour,
        updated.cronMinute
      )
    ).toBe("30 8 * * 1");
    expect(
      formatCronScheduleEs(
        updated.cronDayOfWeek,
        updated.cronHour,
        updated.cronMinute
      )
    ).toBe("Todos los Lunes a las 08:30");
  });

  it("aggregates period data and builds Spanish Ollama summary prompts", () => {
    seedDemoData();
    const { weekStart, weekEnd } = getWeekRange(new Date());
    const dataset = getPeriodDataset(weekStart, weekEnd);

    expect(dataset.stats.tasksCompleted).toBeGreaterThanOrEqual(1);
    expect(dataset.stats.entriesTotal).toBeGreaterThanOrEqual(1);

    const { systemPrompt, userPrompt } = buildWeeklySummaryPrompts({
      weekStart,
      weekEnd,
      customPrompt: "Destacar entregables de clientes.",
    });

    expect(systemPrompt).toContain("Logros y Avances de la Semana");
    expect(systemPrompt).toContain("Destacar entregables de clientes.");
    expect(userPrompt).toContain("TAREAS COMPLETADAS EN EL PERIODO");
    expect(userPrompt).toContain("BITÁCORA DIARIA, REUNIONES Y LLAMADAS EXPRESS");

    const overview = getDashboardOverview();
    expect(overview.counts.pending + overview.counts.inProgress).toBeGreaterThan(0);
    expect(overview.nextCronRunIso).toBeTruthy();
  });

  it("computes the next weekly cron occurrence accurately", () => {
    // Saturday 2026-11-28 21:00 -> next Friday is 2026-12-04 18:00
    const saturday = new Date(2026, 10, 28, 21, 0, 0);
    const nextFriday = computeNextWeeklyRun(5, 18, 0, saturday);
    expect(nextFriday.getDay()).toBe(5);
    expect(nextFriday.getFullYear()).toBe(2026);
    expect(nextFriday.getMonth()).toBe(11);
    expect(nextFriday.getDate()).toBe(4);
    expect(nextFriday.getHours()).toBe(18);
  });

  it("persists Telegram settings and formats expiring tasks & long messages cleanly", () => {
    const saved = updateSettings({
      telegramEnabled: true,
      telegramBotToken: "123456:TEST_TOKEN",
      telegramChatId: "99887766",
      telegramNotifyExpiring: true,
      telegramExpiringDays: 2,
      telegramDailyHour: 8,
      telegramDailyMinute: 30,
      telegramAppUrl: "https://mi-equipo.tailnet.ts.net/",
    });

    expect(saved.telegramEnabled).toBe(true);
    expect(saved.telegramChatId).toBe("99887766");
    expect(saved.telegramExpiringDays).toBe(2);

    const today = new Date();
    const fmt = (offset: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() + offset);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    };

    createTask({ title: "Atrasada <urgente>", dueDate: fmt(-1), priority: "high" });
    createTask({ title: "Para hoy", dueDate: fmt(0), priority: "medium" });
    createTask({ title: "Mañana", dueDate: fmt(1), priority: "low" });
    createTask({ title: "Lejana", dueDate: fmt(10), priority: "low" });

    const expiring = getExpiringTasks(2);
    expect(expiring.overdue).toHaveLength(1);
    expect(expiring.dueToday).toHaveLength(1);
    expect(expiring.upcoming).toHaveLength(1);

    const html = formatExpiringTasksHtml({
      ...expiring,
      daysAhead: 2,
      appUrl: saved.telegramAppUrl,
    });
    expect(html).toContain("Atrasada &lt;urgente&gt;");
    expect(html).toContain("Abrir Bitácora");

    const mdHtml = markdownToTelegramHtml("## 1. Resumen\n- **Avance** con `Ollama`");
    expect(mdHtml).toContain("<b>1. Resumen</b>");
    expect(mdHtml).toContain("• <b>Avance</b> con <code>Ollama</code>");

    const longText = Array.from({ length: 120 }, (_, i) => `Línea ${i} de prueba extensa`).join("\n");
    const chunks = splitTelegramMessage(longText, 500);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.length <= 500)).toBe(true);
  });

  it("handles thinking models, strips <think> tags, and formats durations cleanly", () => {
    expect(isThinkingModel("qwen3:4b")).toBe(true);
    expect(isThinkingModel("deepseek-r1:8b")).toBe(true);
    expect(isThinkingModel("llama3.1:8b")).toBe(false);

    expect(
      stripThinkingTags("<think>razonamiento largo...</think>\n\n## 1. Resumen Ejecutivo\nTodo bien.")
    ).toBe("## 1. Resumen Ejecutivo\nTodo bien.");

    expect(formatDurationMs(179_800)).toBe("3m 0s");
    expect(formatDurationMs(129_000)).toBe("2m 9s");
  });
});
