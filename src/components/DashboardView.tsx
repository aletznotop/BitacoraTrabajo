"use client";

import { useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  NotebookPen,
  PhoneCall,
  Plus,
  Sparkles,
  Users,
  Wand2,
} from "lucide-react";
import {
  formatCronScheduleEs,
  formatHumanDateEs,
  formatLocalDate,
  formatRelativeDueLabel,
  formatShortDateEs,
} from "@/lib/date-utils";
import type { DashboardOverview, EntryCategory, Task } from "@/lib/types";
import {
  cleanMarkdownReport,
  cn,
  ENTRY_CATEGORY_META,
  TASK_PRIORITY_META,
} from "@/lib/utils";
import type { TaskFormValues } from "./TaskModal";

interface DashboardViewProps {
  overview: DashboardOverview | null;
  ollamaConnected: boolean;
  onNavigate: (tab: "dashboard" | "tasks" | "journal" | "summaries" | "settings") => void;
  onOpenNewTask: () => void;
  onOpenNewEntry: (category?: EntryCategory) => void;
  onQuickCreateTask: (values: TaskFormValues) => Promise<void>;
  onToggleTaskComplete: (task: Task) => Promise<void>;
  onSeedDemo: () => Promise<void>;
}

export function DashboardView({
  overview,
  ollamaConnected,
  onNavigate,
  onOpenNewTask,
  onOpenNewEntry,
  onQuickCreateTask,
  onToggleTaskComplete,
  onSeedDemo,
}: DashboardViewProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const [quickDate, setQuickDate] = useState(formatLocalDate());
  const [creatingQuick, setCreatingQuick] = useState(false);
  const [seeding, setSeeding] = useState(false);

  if (!overview) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
          />
        ))}
      </div>
    );
  }

  const isEmpty =
    overview.counts.pending === 0 &&
    overview.counts.inProgress === 0 &&
    overview.counts.completedTotal === 0 &&
    overview.recentEntries.length === 0;

  async function handleQuickTask(e: React.FormEvent) {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setCreatingQuick(true);
    try {
      await onQuickCreateTask({
        title: quickTitle.trim(),
        description: "",
        dueDate: quickDate,
        status: "pending",
        priority: "medium",
        tags: [],
      });
      setQuickTitle("");
    } finally {
      setCreatingQuick(false);
    }
  }

  async function handleSeed() {
    setSeeding(true);
    try {
      await onSeedDemo();
    } finally {
      setSeeding(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase dark:text-indigo-400">
            Semana actual · {formatShortDateEs(overview.weekStart)} –{" "}
            {formatShortDateEs(overview.weekEnd)}
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Tu espacio de enfoque laboral
          </h2>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Hoy es {formatHumanDateEs(overview.today)}.{" "}
            {overview.counts.dueToday > 0
              ? `Tienes ${overview.counts.dueToday} tarea(s) para hoy.`
              : "Sin entregas venciendo hoy."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenNewEntry("express_call")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <PhoneCall className="h-3.5 w-3.5 text-teal-500" />
            Llamada express
          </button>
          <button
            type="button"
            onClick={() => onOpenNewEntry("meeting")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <Users className="h-3.5 w-3.5 text-violet-500" />
            Nueva reunión
          </button>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva tarea
          </button>
        </div>
      </div>

      {/* Onboarding Banner if completely empty */}
      {isEmpty && (
        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-500/25 bg-indigo-500/5 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-indigo-500/15 p-2.5 text-indigo-600 dark:text-indigo-400">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Tu bitácora está lista para estrenar
              </h3>
              <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                Comienza creando tu primera tarea o anotación, o carga datos de
                ejemplo para probar los resúmenes semanales con Ollama al instante.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="shrink-0 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {seeding ? "Cargando..." : "Cargar datos de ejemplo"}
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Tareas pendientes
            </span>
            <span className="rounded-lg bg-amber-500/10 p-1.5 text-amber-600 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
              {overview.counts.pending + overview.counts.inProgress}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              ({overview.counts.inProgress} en progreso)
            </span>
          </div>
          {overview.counts.overdue > 0 && (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              <AlertCircle className="h-3.5 w-3.5" />
              {overview.counts.overdue} vencida(s)
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Completadas (semana)
            </span>
            <span className="rounded-lg bg-emerald-500/10 p-1.5 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
              {overview.counts.completedThisWeek}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              de {overview.counts.completedTotal} históricas
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            Avance registrado esta semana
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Bitácora semanal
            </span>
            <span className="rounded-lg bg-indigo-500/10 p-1.5 text-indigo-600 dark:text-indigo-400">
              <NotebookPen className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-zinc-900 dark:text-zinc-100">
              {overview.counts.entriesThisWeek}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              anotaciones
            </span>
          </div>
          <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
            {overview.counts.meetingsThisWeek} reuniones ·{" "}
            {overview.counts.expressCallsThisWeek} llamadas express
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Cron Semanal IA
            </span>
            <span className="rounded-lg bg-violet-500/10 p-1.5 text-violet-600 dark:text-violet-400">
              <CalendarClock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <span
              className={cn(
                "h-2.5 w-2.5 rounded-full",
                overview.settings.cronEnabled
                  ? "bg-emerald-500"
                  : "bg-zinc-400"
              )}
            />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {overview.settings.cronEnabled ? "Activo" : "Pausado"}
            </span>
          </div>
          <p className="mt-2 truncate text-xs text-zinc-500 dark:text-zinc-400">
            {formatCronScheduleEs(
              overview.settings.cronDayOfWeek,
              overview.settings.cronHour,
              overview.settings.cronMinute
            )}
          </p>
        </div>
      </div>

      {/* Main Two-Column Content */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Urgent Tasks + Quick Add */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Próximas tareas pendientes
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("tasks")}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Ver todas <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Quick Add Task Bar */}
            <form
              onSubmit={handleQuickTask}
              className="mb-4 flex flex-col gap-2 sm:flex-row"
            >
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="Añadir tarea rápida y presiona Enter..."
                className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
              />
              <div className="flex gap-2">
                <input
                  type="date"
                  value={quickDate}
                  onChange={(e) => setQuickDate(e.target.value)}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-xs text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                />
                <button
                  type="submit"
                  disabled={creatingQuick || !quickTitle.trim()}
                  className="rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-700 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  Agregar
                </button>
              </div>
            </form>

            {overview.urgentTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 py-8 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                ¡Todo al día! No tienes tareas pendientes por ahora.
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {overview.urgentTasks.map((task) => {
                  const due = formatRelativeDueLabel(
                    task.dueDate,
                    overview.today
                  );
                  return (
                    <li
                      key={task.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <button
                          type="button"
                          onClick={() => onToggleTaskComplete(task)}
                          className="mt-0.5 text-zinc-400 transition hover:text-emerald-500"
                          title="Marcar como completada"
                        >
                          <Circle className="h-4.5 w-4.5" />
                        </button>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {task.title}
                          </p>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                              {task.description}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={cn(
                            "rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                            TASK_PRIORITY_META[task.priority].badgeClass
                          )}
                        >
                          {TASK_PRIORITY_META[task.priority].label}
                        </span>
                        <span
                          className={cn(
                            "text-xs font-medium",
                            due.isOverdue
                              ? "text-rose-600 dark:text-rose-400"
                              : due.isToday
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-zinc-500 dark:text-zinc-400"
                          )}
                        >
                          {due.label}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Latest AI Weekly Summary Preview */}
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-500" />
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Último resumen semanal con Ollama
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate("summaries")}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Ir a resúmenes <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {overview.latestSummary ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {overview.latestSummary.title}
                  </span>
                  <span>·</span>
                  <span className="font-mono">{overview.latestSummary.model}</span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-medium",
                      overview.latestSummary.triggerSource === "cron"
                        ? "bg-violet-500/12 text-violet-700 dark:text-violet-300"
                        : "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300"
                    )}
                  >
                    {overview.latestSummary.triggerSource === "cron"
                      ? "Cron semanal"
                      : "Manual"}
                  </span>
                </div>
                <p className="line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {overview.latestSummary.summaryMarkdown.replace(/[#*`>]/g, "")}
                </p>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-between gap-3 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-950 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
                    Aún no has generado ningún resumen semanal
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Ollama local está{" "}
                    <span
                      className={
                        ollamaConnected
                          ? "font-semibold text-emerald-600 dark:text-emerald-400"
                          : "font-semibold text-amber-600 dark:text-amber-400"
                      }
                    >
                      {ollamaConnected ? "conectado" : "pendiente de conexión"}
                    </span>
                    . Puedes generar uno ahora o dejar que corra el Cron semanal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("summaries")}
                  className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
                >
                  Generar resumen
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Right: Recent Daily Journal Entries */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Bitácora reciente
              </h3>
              <button
                type="button"
                onClick={() => onNavigate("journal")}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Abrir diario <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {overview.recentEntries.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-200 py-10 text-center dark:border-zinc-800">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Sin anotaciones registradas aún.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenNewEntry("daily")}
                  className="mt-3 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Escribir primera nota
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {overview.recentEntries.map((entry) => {
                  const meta = ENTRY_CATEGORY_META[entry.category];
                  return (
                    <div
                      key={entry.id}
                      className={cn(
                        "rounded-xl border border-zinc-200 border-l-4 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60",
                        meta.accentBorder
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                              meta.badgeClass
                            )}
                          >
                            {meta.label}
                          </span>
                          {entry.aiStatus === "done" && entry.aiSummary && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <Sparkles className="h-2.5 w-2.5" />
                              IA
                            </span>
                          )}
                          {entry.aiStatus === "pending" && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <Loader2 className="h-2.5 w-2.5 animate-spin" />
                              Analizando
                            </span>
                          )}
                          {entry.aiStatus === "skipped" && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Sin IA
                            </span>
                          )}
                          {entry.aiStatus === "error" && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                              <AlertCircle className="h-2.5 w-2.5" />
                              Error IA
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatShortDateEs(entry.entryDate)} · {entry.entryTime}
                        </span>
                      </div>
                      <h4 className="mt-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {entry.title}
                      </h4>
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                        {entry.aiStatus === "done" && entry.aiSummary
                          ? cleanMarkdownReport(entry.aiSummary).replace(
                              /[#*`>]/g,
                              ""
                            )
                          : entry.content}
                      </p>
                      {entry.participants && (
                        <p className="mt-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                          Con: {entry.participants}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
