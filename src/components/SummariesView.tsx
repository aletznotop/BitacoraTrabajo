"use client";

import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  Copy,
  Download,
  FileDown,
  Loader2,
  RefreshCw,
  Send,
  Settings2,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  formatCronScheduleEs,
  formatShortDateEs,
  getLastNDaysRange,
  getPreviousWeekRange,
  getWeekRange,
} from "@/lib/date-utils";
import type { OllamaHealthResult } from "@/lib/ollama";
import type { AppSettings, WeeklySummary } from "@/lib/types";
import { cleanMarkdownReport, cn, formatDurationMs } from "@/lib/utils";

interface SummariesViewProps {
  summaries: WeeklySummary[];
  settings: AppSettings | null;
  ollamaHealth: OllamaHealthResult | null;
  loading: boolean;
  onGenerateSummary: (params: {
    weekStart: string;
    weekEnd: string;
    model?: string;
  }) => Promise<WeeklySummary | null>;
  onDeleteSummary: (id: string) => Promise<void>;
  onSendSummaryToTelegram: (id: string) => Promise<void>;
  onDownloadWeeklyPdf: (params: {
    weekStart: string;
    weekEnd: string;
    summaryId?: string;
  }) => Promise<void>;
  onRefreshOllama: () => Promise<void>;
  onOpenSettings: () => void;
}

export function SummariesView({
  summaries,
  settings,
  ollamaHealth,
  loading,
  onGenerateSummary,
  onDeleteSummary,
  onSendSummaryToTelegram,
  onDownloadWeeklyPdf,
  onRefreshOllama,
  onOpenSettings,
}: SummariesViewProps) {
  const defaultRange = getWeekRange();
  const [rangePreset, setRangePreset] = useState<
    "this_week" | "last_week" | "last_7" | "custom"
  >("this_week");
  const [weekStart, setWeekStart] = useState(defaultRange.weekStart);
  const [weekEnd, setWeekEnd] = useState(defaultRange.weekEnd);
  const [selectedModel, setSelectedModel] = useState(
    settings?.ollamaModel ?? "llama3.2"
  );
  const [generating, setGenerating] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(
    summaries[0]?.id ?? null
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (settings?.ollamaModel) {
      setSelectedModel(settings.ollamaModel);
    }
  }, [settings?.ollamaModel]);

  useEffect(() => {
    if (summaries.length > 0 && !summaries.some((s) => s.id === selectedId)) {
      setSelectedId(summaries[0].id);
    }
  }, [summaries, selectedId]);

  const activeSummary =
    summaries.find((s) => s.id === selectedId) ?? summaries[0] ?? null;

  function applyPreset(preset: "this_week" | "last_week" | "last_7" | "custom") {
    setRangePreset(preset);
    if (preset === "this_week") {
      const r = getWeekRange();
      setWeekStart(r.weekStart);
      setWeekEnd(r.weekEnd);
    } else if (preset === "last_week") {
      const r = getPreviousWeekRange();
      setWeekStart(r.weekStart);
      setWeekEnd(r.weekEnd);
    } else if (preset === "last_7") {
      const r = getLastNDaysRange(7);
      setWeekStart(r.weekStart);
      setWeekEnd(r.weekEnd);
    }
  }

  async function handleGenerate() {
    setGenerating(true);
    try {
      const created = await onGenerateSummary({
        weekStart,
        weekEnd,
        model: selectedModel,
      });
      if (created) {
        setSelectedId(created.id);
      }
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy(markdown: string) {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  }

  function handleDownload(summary: WeeklySummary) {
    const blob = new Blob(
      [`# ${summary.title}\n\n${summary.summaryMarkdown}\n`],
      { type: "text/markdown;charset=utf-8" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `resumen-semanal-${summary.weekStart}-a-${summary.weekEnd}.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const connected = ollamaHealth?.connected ?? false;
  const availableModels = ollamaHealth?.models ?? [];

  return (
    <div className="space-y-6">
      {/* Generator & Ollama Status Panel */}
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Resúmenes semanales con Ollama local
              </h2>
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
                  connected
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    connected ? "bg-emerald-500" : "bg-amber-500"
                  )}
                />
                {connected ? "Ollama conectado" : "Ollama sin conexión"}
              </span>
            </div>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Analiza tus tareas completadas, pendientes, reuniones y llamadas
              express para mostrarte avances y qué falta por realizar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {settings && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                <CalendarClock className="h-3.5 w-3.5 text-violet-500" />
                {settings.cronEnabled
                  ? `Cron: ${formatCronScheduleEs(
                      settings.cronDayOfWeek,
                      settings.cronHour,
                      settings.cronMinute
                    )}`
                  : "Cron automático pausado"}
              </div>
            )}
            <button
              type="button"
              onClick={onRefreshOllama}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title="Verificar estado de Ollama"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Ajustes
            </button>
          </div>
        </div>

        {/* Warning banner when Ollama is unreachable */}
        {!connected && (
          <div className="mt-4 flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  No se pudo conectar con Ollama en{" "}
                  <code className="font-mono">
                    {ollamaHealth?.baseUrl ||
                      settings?.ollamaBaseUrl ||
                      "http://localhost:11434"}
                  </code>
                </p>
                <p className="mt-0.5 opacity-90">
                  Asegúrate de tener Ollama corriendo localmente (
                  <code className="font-mono">ollama serve</code> y un modelo
                  como <code className="font-mono">ollama pull llama3.2</code>) o
                  cambia la URL en Ajustes.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-5">
            <span
              id="summary-period-label"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Periodo a resumir
            </span>
            <div
              role="group"
              aria-labelledby="summary-period-label"
              className="flex flex-wrap gap-1.5"
            >
              {(
                [
                  { id: "this_week", label: "Esta semana" },
                  { id: "last_week", label: "Semana pasada" },
                  { id: "last_7", label: "Últimos 7 días" },
                  { id: "custom", label: "Personalizado" },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                    rangePreset === preset.id
                      ? "border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                  )}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className="mt-2.5 flex items-center gap-2">
              <input
                type="date"
                aria-label="Fecha inicial del periodo"
                value={weekStart}
                onChange={(e) => {
                  setRangePreset("custom");
                  setWeekStart(e.target.value);
                }}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-800 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              />
              <span className="text-xs text-zinc-400">a</span>
              <input
                type="date"
                aria-label="Fecha final del periodo"
                value={weekEnd}
                onChange={(e) => {
                  setRangePreset("custom");
                  setWeekEnd(e.target.value);
                }}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-800 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              />
            </div>
          </div>

          <div className="lg:col-span-4">
            <label
              htmlFor="summary-ollama-model"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              <Bot className="h-3.5 w-3.5" />
              Modelo de Ollama
            </label>
            {availableModels.length > 0 ? (
              <select
                id="summary-ollama-model"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {!availableModels.some((m) => m.name === selectedModel) && (
                  <option value={selectedModel}>{selectedModel}</option>
                )}
                {availableModels.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                    {m.parameterSize ? ` (${m.parameterSize})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="summary-ollama-model"
                type="text"
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                placeholder="llama3.2, qwen2.5, mistral..."
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            )}
          </div>

          <div className="flex flex-col gap-2 lg:col-span-3">
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || !selectedModel.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analizando semana...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generar resumen ahora
                </>
              )}
            </button>

            <button
              type="button"
              disabled={downloadingPdf}
              onClick={async () => {
                setDownloadingPdf(true);
                try {
                  await onDownloadWeeklyPdf({ weekStart, weekEnd });
                } finally {
                  setDownloadingPdf(false);
                }
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <FileDown className="h-3.5 w-3.5 text-rose-500" />
              )}
              Descargar Bitácora PDF
            </button>
          </div>
        </div>
      </div>

      {/* History + Viewer Split */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
      ) : summaries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <Sparkles className="mx-auto h-8 w-8 text-indigo-400" />
          <p className="mt-3 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Sin resúmenes semanales todavía
          </p>
          <p className="mx-auto mt-1 max-w-md text-xs text-zinc-500 dark:text-zinc-400">
            Pulsa &ldquo;Generar resumen ahora&rdquo; para que Ollama analice tus
            tareas y anotaciones de esta semana, o espera la ejecución automática
            del Cron semanal.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* History List */}
          <aside className="space-y-2.5 lg:col-span-4">
            <h3 className="px-1 text-xs font-bold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
              Historial de resúmenes ({summaries.length})
            </h3>
            <div className="space-y-2">
              {summaries.map((item) => {
                const selected = activeSummary?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className={cn(
                      "w-full rounded-2xl border p-4 text-left transition",
                      selected
                        ? "border-indigo-500 bg-indigo-500/8 dark:bg-indigo-500/12"
                        : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                          item.triggerSource === "cron"
                            ? "bg-violet-500/15 text-violet-700 dark:text-violet-300"
                            : "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300"
                        )}
                      >
                        {item.triggerSource === "cron" ? "Cron" : "Manual"}
                      </span>
                      <span
                        className={cn(
                          "text-[11px] font-medium",
                          item.status === "success"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {item.status === "success" ? "Completado" : "Error"}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatShortDateEs(item.weekStart)} –{" "}
                      {formatShortDateEs(item.weekEnd)}
                    </p>
                    <p className="mt-1 flex items-center justify-between font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="truncate">{item.model}</span>
                      <span>{formatDurationMs(item.durationMs)}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Report Viewer */}
          {activeSummary && (
            <div className="min-w-0 overflow-hidden rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
                <div>
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                    {activeSummary.title}
                  </h3>
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    Generado el{" "}
                    {new Date(activeSummary.createdAt).toLocaleString("es-MX")}{" "}
                    · Modelo:{" "}
                    <span className="font-mono font-medium">
                      {activeSummary.model}
                    </span>{" "}
                    · {formatDurationMs(activeSummary.durationMs)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={downloadingPdf}
                    onClick={async () => {
                      setDownloadingPdf(true);
                      try {
                        await onDownloadWeeklyPdf({
                          weekStart: activeSummary.weekStart,
                          weekEnd: activeSummary.weekEnd,
                          summaryId: activeSummary.id,
                        });
                      } finally {
                        setDownloadingPdf(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 transition hover:bg-rose-500/15 disabled:opacity-60 dark:text-rose-300"
                    title="Descargar esta bitácora semanal completa en PDF"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <FileDown className="h-3.5 w-3.5" />
                    )}
                    PDF
                  </button>
                  <button
                    type="button"
                    disabled={sendingTelegram}
                    onClick={async () => {
                      setSendingTelegram(true);
                      try {
                        await onSendSummaryToTelegram(activeSummary.id);
                      } finally {
                        setSendingTelegram(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-700 transition hover:bg-sky-500/15 disabled:opacity-60 dark:text-sky-300"
                    title="Enviar este resumen a tu chat de Telegram"
                  >
                    {sendingTelegram ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Telegram
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSummary.summaryMarkdown)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(activeSummary)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    .md
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSummary(activeSummary.id)}
                    className="rounded-xl border border-zinc-200 p-1.5 text-zinc-500 transition hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600 dark:border-zinc-700 dark:hover:text-rose-400"
                    title="Eliminar resumen"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Snapshot Stats Ribbon */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[
                  {
                    label: "Completadas",
                    value: activeSummary.stats.tasksCompleted,
                    tone: "text-emerald-600 dark:text-emerald-400",
                  },
                  {
                    label: "En progreso",
                    value: activeSummary.stats.tasksInProgress,
                    tone: "text-sky-600 dark:text-sky-400",
                  },
                  {
                    label: "Pendientes",
                    value: activeSummary.stats.tasksPending,
                    tone: "text-amber-600 dark:text-amber-400",
                  },
                  {
                    label: "Reuniones",
                    value: activeSummary.stats.meetings,
                    tone: "text-violet-600 dark:text-violet-400",
                  },
                  {
                    label: "Llamadas",
                    value: activeSummary.stats.expressCalls,
                    tone: "text-teal-600 dark:text-teal-400",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {stat.label}
                    </p>
                    <p className={cn("text-lg font-bold", stat.tone)}>
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Rendered Markdown */}
              <div className="markdown-report mt-6 min-w-0 max-w-full">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                  {cleanMarkdownReport(activeSummary.summaryMarkdown)}
                </ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
