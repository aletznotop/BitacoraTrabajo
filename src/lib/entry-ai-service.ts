import { generateWithOllama } from "./ollama";
import {
  getEntryById,
  getSettings,
  logActivity,
  saveEntryAiResult,
} from "./repositories";
import type { EntryCategory, JournalEntry } from "./types";

const AUTO_SUMMARY_CATEGORIES = new Set<EntryCategory>([
  "meeting",
  "express_call",
]);

export function shouldAutoSummarizeEntry(category: EntryCategory): boolean {
  return AUTO_SUMMARY_CATEGORIES.has(category);
}

export function buildEntrySummaryPrompts(entry: JournalEntry): {
  systemPrompt: string;
  userPrompt: string;
} {
  const kindLabel =
    entry.category === "meeting" ? "reunión de trabajo" : "llamada express";

  const systemPrompt = [
    `Eres un asistente ejecutivo experto en sintetizar notas rápidas de una ${kindLabel}.`,
    "Tu tarea es transformar las anotaciones del usuario en un resumen claro, ordenado, profesional y breve en español.",
    "Organiza la respuesta en Markdown limpio usando exactamente estas secciones breves:",
    "### Síntesis",
    "### Puntos clave y decisiones",
    "### Acuerdos / Seguimientos",
    "Reglas estrictas:",
    "- Sé conciso y fiel únicamente a lo que escribió el usuario; no inventes participantes, fechas ni acuerdos.",
    "- Si no se mencionaron acuerdos explícitos, indica brevemente si se desprende algún seguimiento o escribe 'Sin acuerdos explícitos registrados'.",
    "- Responde directamente en Markdown plano sin envolver la respuesta en bloques de código (no uses ```markdown) ni sangrar líneas con 4 espacios.",
  ].join("\n");

  const metaLines = [
    `Tipo: ${entry.category === "meeting" ? "Reunión" : "Llamada express"}`,
    `Fecha y hora: ${entry.entryDate} ${entry.entryTime}`,
    `Título: ${entry.title}`,
  ];
  if (entry.participants) {
    metaLines.push(`Participantes: ${entry.participants}`);
  }
  if (entry.durationMinutes) {
    metaLines.push(`Duración: ${entry.durationMinutes} min`);
  }
  if (entry.tags.length > 0) {
    metaLines.push(`Etiquetas: ${entry.tags.join(", ")}`);
  }

  const userParts = [
    metaLines.join("\n"),
    `\nNotas registradas:\n${entry.content}`,
  ];
  if (entry.actionItems) {
    userParts.push(`\nAcuerdos anotados por el usuario:\n${entry.actionItems}`);
  }

  return {
    systemPrompt,
    userPrompt: userParts.join("\n"),
  };
}

/**
 * Runs asynchronously in the background ONLY for newly created meetings/express calls
 * whose `aiStatus` is `"pending"`. Never runs on entry updates.
 */
export async function summarizeEntryInBackground(
  entryId: string
): Promise<void> {
  try {
    const entry = getEntryById(entryId);
    if (!entry) return;
    if (!shouldAutoSummarizeEntry(entry.category)) return;
    if (entry.aiStatus !== "pending") return;

    const settings = getSettings();
    const model = settings.ollamaModel.trim() || "llama3.2";
    const { systemPrompt, userPrompt } = buildEntrySummaryPrompts(entry);

    console.info(
      `[Bitácora IA] Iniciando resumen en segundo plano para ${entry.category} "${entry.title}" (id=${entry.id}, modelo=${model})...`
    );

    const result = await generateWithOllama({
      baseUrl: settings.ollamaBaseUrl,
      model,
      systemPrompt,
      userPrompt,
    });

    // Re-check that entry wasn't deleted while Ollama was working
    const stillExists = getEntryById(entryId);
    if (!stillExists) return;

    saveEntryAiResult(entryId, {
      status: "done",
      summary: result.content,
      model: result.modelUsed,
      error: null,
    });

    logActivity({
      actor: "system",
      entityType: "entry",
      entityId: entryId,
      action: "generate",
      title: `Resumen IA automático generado: ${stillExists.title}`,
      details: `Tipo: ${stillExists.category} | Modelo: ${result.modelUsed} | Duración: ${Math.round(result.durationMs / 1000)}s`,
    });

    console.info(
      `[Bitácora IA] Resumen completado para "${stillExists.title}" en ${Math.round(result.durationMs / 1000)}s.`
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Error inesperado al resumir con Ollama.";

    saveEntryAiResult(entryId, {
      status: "error",
      error: message,
    });

    logActivity({
      actor: "system",
      entityType: "entry",
      entityId: entryId,
      action: "error",
      title: "Error en resumen IA automático de anotación",
      details: message,
    });

    console.error(
      `[Bitácora IA] Error resumiendo entrada ${entryId}:`,
      message
    );
  }
}
