import { formatShortDateEs, getWeekRange } from "./date-utils";
import { generateWithOllama } from "./ollama";
import {
  createSummaryRecord,
  getPeriodDataset,
  getSettings,
  updateSettings,
} from "./repositories";
import { sendWeeklySummaryToTelegram } from "./telegram";
import type { EntryCategory, Task, WeeklySummary } from "./types";

const CATEGORY_LABEL: Record<EntryCategory, string> = {
  daily: "Día a día",
  meeting: "Reunión",
  express_call: "Llamada express",
  idea: "Idea / Bloqueo",
};

const PRIORITY_LABEL = {
  high: "Alta",
  medium: "Media",
  low: "Baja",
} as const;

function formatTaskLine(t: Task): string {
  const tags = t.tags.length > 0 ? ` [${t.tags.join(", ")}]` : "";
  const desc = t.description ? ` — ${t.description}` : "";
  return `- **${t.title}** (Fecha: ${t.dueDate} | Prioridad: ${PRIORITY_LABEL[t.priority]})${tags}${desc}`;
}

export function buildWeeklySummaryPrompts(params: {
  weekStart: string;
  weekEnd: string;
  customPrompt?: string;
}): {
  systemPrompt: string;
  userPrompt: string;
  dataset: ReturnType<typeof getPeriodDataset>;
} {
  const dataset = getPeriodDataset(params.weekStart, params.weekEnd);
  const {
    completedInPeriod,
    inProgressTasks,
    pendingTasks,
    overdueTasks,
    entriesInPeriod,
    stats,
  } = dataset;

  const systemPrompt = [
    "Eres un asistente ejecutivo personal de productividad para una bitácora laboral.",
    "Tu objetivo es analizar las tareas completadas, pendientes, anotaciones diarias, reuniones y llamadas express del usuario en un periodo semanal y entregar un resumen claro, accionable y en español profesional.",
    "Estructura tu respuesta en Markdown limpio con exactamente estas secciones:",
    "## 1. Resumen Ejecutivo",
    "## 2. Logros y Avances de la Semana",
    "## 3. Reuniones, Llamadas y Decisiones Clave",
    "## 4. Qué Falta por Realizar (Pendientes y Riesgos)",
    "## 5. Prioridades Sugeridas para la Próxima Semana",
    "Sé conciso, directo y fiel únicamente a la información proporcionada. No inventes datos ni tareas inexistentes. Si falta información en alguna sección, indícalo brevemente.",
    "IMPORTANTE: Responde directamente en Markdown plano sin envolver la respuesta en bloques de código (no uses ```markdown) ni sangrar los encabezados con espacios.",
    params.customPrompt?.trim()
      ? `\nInstrucciones adicionales del usuario:\n${params.customPrompt.trim()}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const sections: string[] = [
    `Periodo analizado: ${params.weekStart} al ${params.weekEnd}`,
    `Métricas: ${stats.tasksCompleted} tareas completadas en el periodo, ${stats.tasksInProgress} en progreso, ${stats.tasksPending} pendientes (${stats.tasksOverdue} vencidas), ${stats.entriesTotal} anotaciones (${stats.dailyNotes} día a día, ${stats.meetings} reuniones, ${stats.expressCalls} llamadas express, ${stats.ideas} ideas/bloqueos).`,
  ];

  sections.push(
    "\n### TAREAS COMPLETADAS EN EL PERIODO\n" +
      (completedInPeriod.length > 0
        ? completedInPeriod.map(formatTaskLine).join("\n")
        : "- Ninguna tarea marcada como completada en este periodo.")
  );

  sections.push(
    "\n### TAREAS EN PROGRESO\n" +
      (inProgressTasks.length > 0
        ? inProgressTasks.map(formatTaskLine).join("\n")
        : "- Sin tareas en progreso actualmente.")
  );

  sections.push(
    "\n### TAREAS PENDIENTES\n" +
      (pendingTasks.length > 0
        ? pendingTasks.map(formatTaskLine).join("\n")
        : "- Sin tareas pendientes registradas.")
  );

  if (overdueTasks.length > 0) {
    sections.push(
      "\n### ALERTAS: TAREAS VENCIDAS\n" +
        overdueTasks.map(formatTaskLine).join("\n")
    );
  }

  sections.push(
    "\n### BITÁCORA DIARIA, REUNIONES Y LLAMADAS EXPRESS\n" +
      (entriesInPeriod.length > 0
        ? entriesInPeriod
            .map((e) => {
              const meta: string[] = [
                `${e.entryDate} ${e.entryTime}`,
                CATEGORY_LABEL[e.category],
              ];
              if (e.participants) meta.push(`Participantes: ${e.participants}`);
              if (e.durationMinutes)
                meta.push(`Duración: ${e.durationMinutes} min`);
              const actions = e.actionItems
                ? `\n  Acuerdos / Acciones: ${e.actionItems}`
                : "";
              return `- **[${meta.join(" | ")}] ${e.title}**\n  ${e.content}${actions}`;
            })
            .join("\n\n")
        : "- No hay anotaciones registradas en este periodo.")
  );

  return {
    systemPrompt,
    userPrompt: sections.join("\n"),
    dataset,
  };
}

export async function generateWeeklySummary(options?: {
  weekStart?: string;
  weekEnd?: string;
  model?: string;
  triggerSource?: "cron" | "manual";
}): Promise<WeeklySummary> {
  const settings = getSettings();
  const defaultRange = getWeekRange(new Date());
  const weekStart = options?.weekStart || defaultRange.weekStart;
  const weekEnd = options?.weekEnd || defaultRange.weekEnd;
  const model = options?.model?.trim() || settings.ollamaModel;
  const triggerSource = options?.triggerSource ?? "manual";

  const title = `Resumen semanal (${formatShortDateEs(weekStart)} – ${formatShortDateEs(weekEnd)})`;
  const { systemPrompt, userPrompt, dataset } = buildWeeklySummaryPrompts({
    weekStart,
    weekEnd,
    customPrompt: settings.customPrompt,
  });

  const startedAt = Date.now();

  try {
    const result = await generateWithOllama({
      baseUrl: settings.ollamaBaseUrl,
      model,
      systemPrompt,
      userPrompt,
    });

    const summary = createSummaryRecord({
      weekStart,
      weekEnd,
      title,
      summaryMarkdown: result.content,
      model: result.modelUsed,
      triggerSource,
      status: "success",
      stats: dataset.stats,
      durationMs: result.durationMs,
    });

    if (triggerSource === "cron") {
      updateSettings({
        lastCronRunAt: new Date().toISOString(),
        lastCronStatus: "success",
      });

      if (
        settings.telegramEnabled &&
        settings.telegramNotifySummary &&
        settings.telegramBotToken &&
        settings.telegramChatId
      ) {
        try {
          await sendWeeklySummaryToTelegram(summary, "cron");
          console.info(
            `[Bitácora Telegram] Resumen semanal enviado automáticamente (id=${summary.id}).`
          );
        } catch (tgErr) {
          console.error(
            "[Bitácora Telegram] No se pudo enviar el resumen semanal:",
            tgErr
          );
        }
      }
    }

    return summary;
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Error inesperado al generar el resumen semanal con Ollama.";

    const failedRecord = createSummaryRecord({
      weekStart,
      weekEnd,
      title,
      summaryMarkdown: `> No se pudo generar el resumen con Ollama.\n>\n> **Detalle:** ${message}`,
      model,
      triggerSource,
      status: "error",
      errorMessage: message,
      stats: dataset.stats,
      durationMs: Date.now() - startedAt,
    });

    if (triggerSource === "cron") {
      updateSettings({
        lastCronRunAt: new Date().toISOString(),
        lastCronStatus: `error: ${message}`,
      });
    }

    return failedRecord;
  }
}
