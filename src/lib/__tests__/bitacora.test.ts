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
  listActivityLogs,
  listEntries,
  listTasks,
  saveEntryAiResult,
  seedDemoData,
  updateEntry,
  updateSettings,
  updateTask,
} from "@/lib/repositories";
import { buildActivityLogsExcel } from "@/lib/excel-export";
import {
  buildEntrySummaryPrompts,
  precheckOllamaForEntry,
  shouldAutoSummarizeEntry,
} from "@/lib/entry-ai-service";
import { isThinkingModel, stripThinkingTags } from "@/lib/ollama";
import { generateWeeklyBitacoraPdf } from "@/lib/pdf-report";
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

    expect(
      stripThinkingTags("```markdown\n## 1. Resumen Ejecutivo\n- **Avance:** POS\n```")
    ).toBe("## 1. Resumen Ejecutivo\n- **Avance:** POS");

    expect(
      stripThinkingTags("    ## 1. Resumen Ejecutivo\n    - **Avance:** POS")
    ).toBe("## 1. Resumen Ejecutivo\n- **Avance:** POS");

    expect(formatDurationMs(179_800)).toBe("3m 0s");
    expect(formatDurationMs(129_000)).toBe("2m 9s");
  });

  it("logs every movement, exports activity logs to Excel, and builds weekly PDF", async () => {
    seedDemoData();
    const t = createTask({
      title: "Revisar métricas de producción (áéíóúñ)",
      description: "Validar alertas y tiempos de respuesta",
      dueDate: "2026-11-30",
      priority: "high",
      actor: "telegram",
    });
    updateTask(t.id, { status: "completed" });
    updateSettings({ telegramBotToken: "SECRET_SHOULD_NEVER_APPEAR_IN_LOGS" });

    const allLogs = listActivityLogs();
    expect(allLogs.length).toBeGreaterThanOrEqual(4);
    expect(allLogs.some((l) => l.actor === "telegram" && l.action === "create")).toBe(true);
    expect(allLogs.some((l) => l.action === "complete")).toBe(true);
    // Ensure sensitive tokens are never logged
    expect(
      allLogs.some(
        (l) =>
          l.title.includes("SECRET_SHOULD_NEVER_APPEAR") ||
          l.details.includes("SECRET_SHOULD_NEVER_APPEAR")
      )
    ).toBe(false);

    // Export Excel (.xlsx starts with ZIP magic bytes "PK")
    const xlsxBuf = await buildActivityLogsExcel(allLogs);
    expect(xlsxBuf.byteLength).toBeGreaterThan(2000);
    expect(xlsxBuf.subarray(0, 2).toString("utf8")).toBe("PK");

    // Generate weekly PDF (starts with "%PDF-")
    const { weekStart, weekEnd } = getWeekRange(new Date());
    const pdfBytes = await generateWeeklyBitacoraPdf({ weekStart, weekEnd });
    expect(pdfBytes.byteLength).toBeGreaterThan(1500);
    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("utf8")).toBe("%PDF-");
  });

  it("auto-summarizes only meetings & express calls on initial creation and never resets on update", () => {
    expect(shouldAutoSummarizeEntry("meeting")).toBe(true);
    expect(shouldAutoSummarizeEntry("express_call")).toBe(true);
    expect(shouldAutoSummarizeEntry("daily")).toBe(false);
    expect(shouldAutoSummarizeEntry("idea")).toBe(false);

    const entry = createEntry({
      entryDate: "2026-12-30",
      entryTime: "12:30",
      category: "express_call",
      title: "Llamada express con finanzas",
      content: "Revisamos cancelaciones en POS y validación de reembolsos.",
      participants: "Luis, Okairy",
      durationMinutes: 10,
      aiStatus: "pending",
    });
    expect(entry.aiStatus).toBe("pending");

    const prompts = buildEntrySummaryPrompts(entry);
    expect(prompts.systemPrompt).toContain("llamada express");
    expect(prompts.userPrompt).toContain("Luis, Okairy");

    const summarized = saveEntryAiResult(entry.id, {
      status: "done",
      summary: "### Síntesis\nSe validaron cancelaciones y reembolsos en POS.",
      model: "qwen3:4b",
    });
    expect(summarized?.aiStatus).toBe("done");
    expect(summarized?.aiModel).toBe("qwen3:4b");
    expect(summarized?.content).toBe(
      "Revisamos cancelaciones en POS y validación de reembolsos."
    );

    // Updating the entry later must NOT retrigger AI or wipe the AI summary,
    // and allows editing aiSummary and content independently
    const updated = updateEntry(entry.id, {
      content: "Revisamos cancelaciones en POS, reembolsos y notas de crédito.",
      aiSummary: "### Síntesis editada\nSe validaron cancelaciones, reembolsos y notas de crédito.",
    });
    expect(updated?.aiStatus).toBe("done");
    expect(updated?.aiSummary).toContain("Síntesis editada");
    expect(updated?.content).toContain("notas de crédito");
  });

  it("saves skipped status when Ollama is offline and pre-check reports unavailable", async () => {
    const skipped = createEntry({
      entryDate: "2026-12-30",
      entryTime: "16:00",
      category: "meeting",
      title: "Reunión sin Ollama corriendo",
      content: "Anotaciones directas guardadas sin análisis.",
      aiStatus: "skipped",
      aiError: "Ollama no está corriendo en http://127.0.0.1:19999.",
    });

    expect(skipped.aiStatus).toBe("skipped");
    expect(skipped.aiError).toContain("Ollama no está corriendo");
    expect(skipped.aiSummary).toBe("");

    // Point settings to an unreachable localhost port to test fast precheck failure
    updateSettings({ ollamaBaseUrl: "http://127.0.0.1:19999" });
    const precheck = await precheckOllamaForEntry();
    expect(precheck.available).toBe(false);
    expect(precheck.reason).toBeTruthy();
  });
});
