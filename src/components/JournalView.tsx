"use client";

import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileDown,
  FileText,
  Lightbulb,
  ListChecks,
  Loader2,
  NotebookPen,
  PhoneCall,
  Plus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Timer,
  Trash2,
  Users,
} from "lucide-react";
import {
  formatHumanDateEs,
  formatLocalDate,
  formatLocalTime,
  getWeekRange,
} from "@/lib/date-utils";
import type { EntryCategory, JournalEntry } from "@/lib/types";
import { cleanMarkdownReport, cn, ENTRY_CATEGORY_META } from "@/lib/utils";
import type { EntryFormValues } from "./EntryModal";

interface JournalViewProps {
  entries: JournalEntry[];
  loading: boolean;
  onQuickCreateEntry: (values: EntryFormValues) => Promise<void>;
  onOpenNewEntry: (category?: EntryCategory) => void;
  onEditEntry: (entry: JournalEntry) => void;
  onDeleteEntry: (entry: JournalEntry) => Promise<void>;
  onRetryEntryAi: (entry: JournalEntry) => Promise<void>;
  onConvertEntryToTask: (entry: JournalEntry) => void;
  onDownloadWeeklyPdf: (params: {
    weekStart: string;
    weekEnd: string;
  }) => Promise<void>;
}

const CATEGORY_TABS: Array<{
  value: EntryCategory | "all";
  label: string;
  icon?: typeof NotebookPen;
}> = [
  { value: "all", label: "Todas" },
  { value: "daily", label: "Día a día", icon: NotebookPen },
  { value: "meeting", label: "Reuniones", icon: Users },
  { value: "express_call", label: "Llamadas express", icon: PhoneCall },
  { value: "idea", label: "Ideas / Bloqueos", icon: Lightbulb },
];

export function JournalView({
  entries,
  loading,
  onQuickCreateEntry,
  onOpenNewEntry,
  onEditEntry,
  onDeleteEntry,
  onRetryEntryAi,
  onConvertEntryToTask,
  onDownloadWeeklyPdf,
}: JournalViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<EntryCategory | "all">(
    "all"
  );
  const [search, setSearch] = useState("");
  const [expandedOriginals, setExpandedOriginals] = useState<
    Record<string, boolean>
  >({});
  const [retryingId, setRetryingId] = useState<string | null>(null);

  // Quick inline composer state
  const [quickCategory, setQuickCategory] = useState<EntryCategory>("daily");
  const [quickTitle, setQuickTitle] = useState("");
  const [quickContent, setQuickContent] = useState("");
  const [quickParticipants, setQuickParticipants] = useState("");
  const [quickDuration, setQuickDuration] = useState("");
  const [submittingQuick, setSubmittingQuick] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const today = formatLocalDate();

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (categoryFilter !== "all" && entry.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${entry.title} ${entry.content} ${entry.aiSummary ?? ""} ${entry.participants} ${entry.actionItems} ${entry.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, categoryFilter, search]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, JournalEntry[]>();
    for (const entry of filteredEntries) {
      const list = map.get(entry.entryDate) ?? [];
      list.push(entry);
      map.set(entry.entryDate, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredEntries]);

  async function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim() || !quickContent.trim()) return;
    setSubmittingQuick(true);
    try {
      const parsedDuration = quickDuration.trim()
        ? Number.parseInt(quickDuration.trim(), 10)
        : null;

      await onQuickCreateEntry({
        entryDate: formatLocalDate(),
        entryTime: formatLocalTime(),
        category: quickCategory,
        title: quickTitle.trim(),
        content: quickContent.trim(),
        participants: quickParticipants.trim(),
        durationMinutes:
          parsedDuration && !Number.isNaN(parsedDuration) && parsedDuration > 0
            ? parsedDuration
            : null,
        actionItems: "",
        tags: [],
      });

      setQuickTitle("");
      setQuickContent("");
      setQuickParticipants("");
      setQuickDuration("");
    } finally {
      setSubmittingQuick(false);
    }
  }

  const isCallOrMeeting =
    quickCategory === "meeting" || quickCategory === "express_call";

  return (
    <div className="space-y-6">
      {/* Quick Capture Composer */}
      <form
        onSubmit={handleQuickSubmit}
        className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["daily", "meeting", "express_call", "idea"] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setQuickCategory(cat)}
                  className={cn(
                    "rounded-xl border px-3 py-1.5 text-xs font-medium transition",
                    quickCategory === cat
                      ? "border-indigo-500 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                  )}
                >
                  {ENTRY_CATEGORY_META[cat].label}
                </button>
              )
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenNewEntry(quickCategory)}
            className="text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
          >
            Formulario completo (fecha, acuerdos, etiquetas)
          </button>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                quickCategory === "meeting"
                  ? "Título de la reunión..."
                  : quickCategory === "express_call"
                    ? "Asunto de la llamada express..."
                    : "Título breve de tu anotación de hoy..."
              }
              className={cn(
                "rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900",
                isCallOrMeeting ? "sm:col-span-6" : "sm:col-span-12"
              )}
            />
            {isCallOrMeeting && (
              <>
                <input
                  type="text"
                  value={quickParticipants}
                  onChange={(e) => setQuickParticipants(e.target.value)}
                  placeholder="Participantes / contacto"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900 sm:col-span-4"
                />
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={quickDuration}
                  onChange={(e) => setQuickDuration(e.target.value)}
                  placeholder="Min"
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900 sm:col-span-2"
                />
              </>
            )}
          </div>

          <textarea
            rows={3}
            value={quickContent}
            onChange={(e) => setQuickContent(e.target.value)}
            placeholder={ENTRY_CATEGORY_META[quickCategory].placeholder}
            className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              {isCallOrMeeting ? (
                <span className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="h-3.5 w-3.5" />
                  Al guardar, se verificará si Ollama está corriendo para
                  generar un resumen mejorado en segundo plano ({today}).
                </span>
              ) : (
                `Se guarda automáticamente con fecha y hora actual (${today}).`
              )}
            </span>
            <button
              type="submit"
              disabled={
                submittingQuick || !quickTitle.trim() || !quickContent.trim()
              }
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-45"
            >
              <Send className="h-3.5 w-3.5" />
              {submittingQuick ? "Guardando..." : "Registrar nota"}
            </button>
          </div>
        </div>
      </form>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setCategoryFilter(tab.value)}
              className={cn(
                "rounded-xl px-3 py-1.5 text-xs font-medium transition",
                categoryFilter === tab.value
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar en tu bitácora..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
            />
          </div>
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={async () => {
              setDownloadingPdf(true);
              try {
                const { weekStart, weekEnd } = getWeekRange(new Date());
                await onDownloadWeeklyPdf({ weekStart, weekEnd });
              } finally {
                setDownloadingPdf(false);
              }
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-500/15 disabled:opacity-60 dark:text-rose-300"
            title="Descargar la bitácora de esta semana en PDF"
          >
            {downloadingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            Bitácora semanal (PDF)
          </button>
        </div>
      </div>

      {/* Chronological Timeline */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : groupedByDate.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            No hay anotaciones registradas aún
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Usa el editor superior para documentar tu jornada, reuniones o llamadas express.
          </p>
          <button
            type="button"
            onClick={() => onOpenNewEntry("daily")}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Nueva anotación
          </button>
        </div>
      ) : (
        <div className="space-y-7">
          {groupedByDate.map(([dateKey, dayEntries]) => (
            <section key={dateKey} className="space-y-3">
              <div className="flex items-center gap-3">
                <h3 className="text-xs font-bold tracking-wider text-zinc-600 uppercase dark:text-zinc-400">
                  {dateKey === today
                    ? `Hoy · ${formatHumanDateEs(dateKey)}`
                    : formatHumanDateEs(dateKey)}
                </h3>
                <div className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
                <span className="text-xs text-zinc-400">
                  {dayEntries.length} nota(s)
                </span>
              </div>

              <div className="space-y-3">
                {dayEntries.map((entry) => {
                  const meta = ENTRY_CATEGORY_META[entry.category];
                  return (
                    <article
                      key={entry.id}
                      className={cn(
                        "group rounded-2xl border border-zinc-200 border-l-4 bg-white p-5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700",
                        meta.accentBorder
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={cn(
                              "rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold",
                              meta.badgeClass
                            )}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                            {entry.entryTime}
                          </span>
                          {entry.durationMinutes && (
                            <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                              <Timer className="h-3.5 w-3.5" />
                              {entry.durationMinutes} min
                            </span>
                          )}
                          {entry.participants && (
                            <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                              <Users className="h-3.5 w-3.5" />
                              {entry.participants}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onConvertEntryToTask(entry)}
                            className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-indigo-500/40 hover:bg-indigo-500/10 hover:text-indigo-700 dark:border-zinc-700 dark:text-zinc-300 dark:hover:text-indigo-300"
                            title="Crear tarea pendiente a partir de esta nota"
                          >
                            <CheckSquare className="h-3.5 w-3.5" />
                            Crear tarea
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditEntry(entry)}
                            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                            title="Editar"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry)}
                            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                            title="Eliminar"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <h4 className="mt-2.5 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                        {entry.title}
                      </h4>

                      {entry.aiStatus === "done" && entry.aiSummary ? (
                        <div className="mt-3 space-y-2.5">
                          <div className="min-w-0 overflow-hidden rounded-xl border border-indigo-500/25 bg-indigo-500/6 p-4 dark:bg-indigo-500/10">
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-indigo-700 uppercase dark:text-indigo-300">
                                <Sparkles className="h-3.5 w-3.5" />
                                Mejorado con Ollama
                              </span>
                              {entry.aiModel && (
                                <span className="rounded-md bg-indigo-500/15 px-2 py-0.5 font-mono text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                                  {entry.aiModel}
                                </span>
                              )}
                            </div>
                            <div className="markdown-report text-sm">
                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                {cleanMarkdownReport(entry.aiSummary)}
                              </ReactMarkdown>
                            </div>
                          </div>

                          <div>
                            <button
                              type="button"
                              aria-expanded={Boolean(
                                expandedOriginals[entry.id]
                              )}
                              onClick={() =>
                                setExpandedOriginals((prev) => ({
                                  ...prev,
                                  [entry.id]: !prev[entry.id],
                                }))
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              {expandedOriginals[entry.id]
                                ? "Ocultar nota original"
                                : "Ver nota original"}
                              {expandedOriginals[entry.id] ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>

                            {expandedOriginals[entry.id] && (
                              <div className="mt-2 rounded-xl border border-zinc-200/80 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                                <p className="mb-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                                  Nota original escrita por ti
                                </p>
                                <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                                  {entry.content}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                          {entry.content}
                        </p>
                      )}

                      {entry.actionItems && (
                        <div className="mt-3.5 rounded-xl border border-zinc-200/80 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/70">
                          <p className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                            <ListChecks className="h-3.5 w-3.5 text-indigo-500" />
                            Acuerdos / Siguientes pasos
                          </p>
                          <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-700 dark:text-zinc-300">
                            {entry.actionItems}
                          </p>
                        </div>
                      )}

                      {entry.aiStatus === "pending" && (
                        <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/8 px-3.5 py-2.5 text-xs text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                          <span>
                            Ollama está generando un resumen mejorado en segundo
                            plano... Te avisaremos aquí cuando termine.
                          </span>
                        </div>
                      )}

                      {entry.aiStatus === "skipped" && (
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-300">
                          <div className="flex items-start gap-2">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <div>
                              <span className="font-semibold">
                                Guardada sin análisis — Ollama no estaba corriendo.
                              </span>
                              {entry.aiError && (
                                <p className="mt-0.5 text-[11px] opacity-90">
                                  {entry.aiError}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={retryingId === entry.id}
                            onClick={async () => {
                              setRetryingId(entry.id);
                              try {
                                await onRetryEntryAi(entry);
                              } finally {
                                setRetryingId(null);
                              }
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900 transition hover:bg-white disabled:opacity-50 dark:bg-zinc-900/70 dark:text-amber-200 dark:hover:bg-zinc-900"
                          >
                            {retryingId === entry.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Sparkles className="h-3 w-3" />
                            )}
                            Analizar ahora
                          </button>
                        </div>
                      )}

                      {entry.aiStatus === "error" && (
                        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                          <div className="flex items-start gap-2">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <div>
                              <span className="font-semibold">
                                Error al generar el resumen con Ollama.
                              </span>
                              {entry.aiError && (
                                <p className="mt-0.5 text-[11px] opacity-90">
                                  {entry.aiError}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={retryingId === entry.id}
                            onClick={async () => {
                              setRetryingId(entry.id);
                              try {
                                await onRetryEntryAi(entry);
                              } finally {
                                setRetryingId(null);
                              }
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-500/40 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-rose-800 transition hover:bg-white disabled:opacity-50 dark:bg-zinc-900/70 dark:text-rose-200 dark:hover:bg-zinc-900"
                          >
                            {retryingId === entry.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <RefreshCw className="h-3 w-3" />
                            )}
                            Reintentar análisis
                          </button>
                        </div>
                      )}

                      {entry.tags.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {entry.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
