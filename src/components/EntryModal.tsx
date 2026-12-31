"use client";

import { useEffect, useState } from "react";
import {
  Calendar,
  Clock,
  Lightbulb,
  ListChecks,
  NotebookPen,
  PhoneCall,
  Sparkles,
  Tag,
  Timer,
  Users,
  X,
} from "lucide-react";
import { formatLocalDate, formatLocalTime } from "@/lib/date-utils";
import type { EntryCategory, JournalEntry } from "@/lib/types";
import { cn, ENTRY_CATEGORY_META } from "@/lib/utils";

export interface EntryFormValues {
  entryDate: string;
  entryTime: string;
  category: EntryCategory;
  title: string;
  content: string;
  aiSummary?: string;
  participants: string;
  durationMinutes: number | null;
  actionItems: string;
  tags: string[];
}

interface EntryModalProps {
  open: boolean;
  editingEntry: JournalEntry | null;
  defaultCategory?: EntryCategory;
  onClose: () => void;
  onSave: (values: EntryFormValues, entryId?: string) => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{
  value: EntryCategory;
  label: string;
  icon: typeof NotebookPen;
}> = [
  { value: "daily", label: "Día a día", icon: NotebookPen },
  { value: "meeting", label: "Reunión", icon: Users },
  { value: "express_call", label: "Llamada express", icon: PhoneCall },
  { value: "idea", label: "Idea / Bloqueo", icon: Lightbulb },
];

export function EntryModal({
  open,
  editingEntry,
  defaultCategory = "daily",
  onClose,
  onSave,
}: EntryModalProps) {
  const [category, setCategory] = useState<EntryCategory>(defaultCategory);
  const [entryDate, setEntryDate] = useState(formatLocalDate());
  const [entryTime, setEntryTime] = useState(formatLocalTime());
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [aiSummary, setAiSummary] = useState("");
  const [participants, setParticipants] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [actionItems, setActionItems] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingEntry) {
      setCategory(editingEntry.category);
      setEntryDate(editingEntry.entryDate);
      setEntryTime(editingEntry.entryTime);
      setTitle(editingEntry.title);
      setContent(editingEntry.content);
      setAiSummary(editingEntry.aiSummary ?? "");
      setParticipants(editingEntry.participants);
      setDurationMinutes(
        editingEntry.durationMinutes != null
          ? String(editingEntry.durationMinutes)
          : ""
      );
      setActionItems(editingEntry.actionItems);
      setTagsInput(editingEntry.tags.join(", "));
    } else {
      setCategory(defaultCategory);
      setEntryDate(formatLocalDate());
      setEntryTime(formatLocalTime());
      setTitle("");
      setContent("");
      setAiSummary("");
      setParticipants("");
      setDurationMinutes(defaultCategory === "express_call" ? "10" : "");
      setActionItems("");
      setTagsInput("");
    }
  }, [open, editingEntry, defaultCategory]);

  if (!open) return null;

  const isCallOrMeeting =
    category === "meeting" || category === "express_call";
  const hasAiSummary = Boolean(
    editingEntry && (editingEntry.aiSummary || editingEntry.aiStatus === "done")
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError("El título y las notas son obligatorios.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const parsedDuration = durationMinutes.trim()
        ? Number.parseInt(durationMinutes.trim(), 10)
        : null;

      const tags = tagsInput
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 10);

      await onSave(
        {
          entryDate,
          entryTime,
          category,
          title: title.trim(),
          content: content.trim(),
          ...(hasAiSummary ? { aiSummary: aiSummary.trim() } : {}),
          participants: participants.trim(),
          durationMinutes:
            parsedDuration && !Number.isNaN(parsedDuration) && parsedDuration > 0
              ? parsedDuration
              : null,
          actionItems: actionItems.trim(),
          tags,
        },
        editingEntry?.id
      );
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo guardar la anotación."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-200 bg-white px-6 py-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <h2
              id="entry-modal-title"
              className="text-base font-semibold text-zinc-900 dark:text-zinc-100"
            >
              {editingEntry ? "Editar anotación" : "Nueva anotación en bitácora"}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Registra avances del día, reuniones o llamadas express.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            aria-label="Cerrar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          <div>
            <span
              id="entry-category-label"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Tipo de registro
            </span>
            <div
              role="group"
              aria-labelledby="entry-category-label"
              className="grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
              {CATEGORY_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = category === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCategory(opt.value)}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-medium transition",
                      active
                        ? "border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label
                htmlFor="entry-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                <Calendar className="h-3.5 w-3.5" />
                Fecha
              </label>
              <input
                id="entry-date"
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="sm:col-span-1">
              <label
                htmlFor="entry-time"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                <Clock className="h-3.5 w-3.5" />
                Hora
              </label>
              <input
                id="entry-time"
                type="time"
                required
                value={entryTime}
                onChange={(e) => setEntryTime(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div className="sm:col-span-1">
              <label
                htmlFor="entry-duration"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                <Timer className="h-3.5 w-3.5" />
                Duración (min)
              </label>
              <input
                id="entry-duration"
                type="number"
                min={1}
                max={600}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                placeholder={category === "express_call" ? "10" : "30"}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="entry-title"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Título / Asunto *
            </label>
            <input
              id="entry-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                category === "meeting"
                  ? "Ej. Daily / Revisión de sprint con producto"
                  : category === "express_call"
                    ? "Ej. Llamada rápida con soporte sobre despliegue"
                    : "Ej. Avance en integración de pagos"
              }
              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          {isCallOrMeeting && (
            <div>
              <label
                htmlFor="entry-participants"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                <Users className="h-3.5 w-3.5" />
                {category === "meeting"
                  ? "Participantes"
                  : "Con quién hablaste"}
              </label>
              <input
                id="entry-participants"
                type="text"
                value={participants}
                onChange={(e) => setParticipants(e.target.value)}
                placeholder="Ej. Ana (PM), Luis (Tech Lead)"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          )}

          {hasAiSummary && (
            <div>
              <label
                htmlFor="entry-ai-summary"
                className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-indigo-700 dark:text-indigo-300"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Resumen mejorado con Ollama (Markdown)
                </span>
                {editingEntry?.aiModel && (
                  <span className="rounded-md bg-indigo-500/12 px-2 py-0.5 font-mono text-[10px]">
                    {editingEntry.aiModel}
                  </span>
                )}
              </label>
              <textarea
                id="entry-ai-summary"
                rows={7}
                value={aiSummary}
                onChange={(e) => setAiSummary(e.target.value)}
                placeholder="Resumen generado por Ollama..."
                className="w-full resize-y rounded-xl border border-indigo-500/35 bg-indigo-500/4 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-indigo-500/35 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="entry-content"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              {hasAiSummary
                ? "Nota original escrita por ti *"
                : "Anotaciones / Detalle *"}
            </label>
            <textarea
              id="entry-content"
              rows={hasAiSummary ? 4 : 5}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder={ENTRY_CATEGORY_META[category].placeholder}
              className="w-full resize-y rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="entry-action-items"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              <ListChecks className="h-3.5 w-3.5" />
              Acuerdos / Siguientes pasos (opcional)
            </label>
            <textarea
              id="entry-action-items"
              rows={2}
              value={actionItems}
              onChange={(e) => setActionItems(e.target.value)}
              placeholder="Ej. Enviar minuta hoy antes de las 5pm, validar ambiente de staging..."
              className="w-full resize-none rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="entry-tags"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              <Tag className="h-3.5 w-3.5" />
              Etiquetas (separadas por coma)
            </label>
            <input
              id="entry-tags"
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="cliente, arquitectura, seguimiento"
              className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          {!editingEntry && isCallOrMeeting && (
            <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/8 px-3.5 py-2.5 text-xs text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
              Al guardar esta {category === "meeting" ? "reunión" : "llamada express"}{" "}
              por primera vez, se verificará si Ollama está corriendo para
              generar un resumen mejorado en segundo plano. Si Ollama está
              apagado, se guardará sin análisis y podrás analizarla después.
            </div>
          )}

          {editingEntry && isCallOrMeeting && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              Tus cambios manuales se guardarán directamente sin volver a
              ejecutar Ollama en segundo plano.
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving
                ? "Guardando..."
                : editingEntry
                  ? "Actualizar anotación"
                  : "Guardar en bitácora"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
