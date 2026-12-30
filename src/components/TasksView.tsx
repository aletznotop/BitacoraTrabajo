"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Circle,
  Columns3,
  Edit3,
  List,
  PlayCircle,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import {
  formatLocalDate,
  formatRelativeDueLabel,
} from "@/lib/date-utils";
import type { Task, TaskPriority, TaskStatus } from "@/lib/types";
import {
  cn,
  TASK_PRIORITY_META,
  TASK_STATUS_META,
} from "@/lib/utils";

interface TasksViewProps {
  tasks: Task[];
  loading: boolean;
  onOpenNewTask: () => void;
  onEditTask: (task: Task) => void;
  onUpdateStatus: (task: Task, status: TaskStatus) => Promise<void>;
  onDeleteTask: (task: Task) => Promise<void>;
}

export function TasksView({
  tasks,
  loading,
  onOpenNewTask,
  onEditTask,
  onUpdateStatus,
  onDeleteTask,
}: TasksViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "all" | "active">(
    "all"
  );
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "all">(
    "all"
  );
  const [viewMode, setViewMode] = useState<"list" | "board">("list");

  const today = formatLocalDate();

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter === "active" && task.status === "completed") return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "active" &&
        task.status !== statusFilter
      ) {
        return false;
      }
      if (priorityFilter !== "all" && task.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const hay = `${task.title} ${task.description} ${task.tags.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  const grouped = useMemo(() => {
    const overdue: Task[] = [];
    const dueToday: Task[] = [];
    const upcoming: Task[] = [];
    const completed: Task[] = [];

    for (const task of filteredTasks) {
      if (task.status === "completed") {
        completed.push(task);
      } else if (task.dueDate < today) {
        overdue.push(task);
      } else if (task.dueDate === today) {
        dueToday.push(task);
      } else {
        upcoming.push(task);
      }
    }

    return [
      { key: "overdue", label: "Vencidas", tone: "text-rose-600 dark:text-rose-400", items: overdue },
      { key: "today", label: "Para hoy", tone: "text-amber-600 dark:text-amber-400", items: dueToday },
      { key: "upcoming", label: "Próximas", tone: "text-indigo-600 dark:text-indigo-400", items: upcoming },
      { key: "completed", label: "Completadas", tone: "text-emerald-600 dark:text-emerald-400", items: completed },
    ].filter((g) => g.items.length > 0);
  }, [filteredTasks, today]);

  const boardColumns: Array<{ status: TaskStatus; title: string; items: Task[] }> =
    useMemo(
      () => [
        {
          status: "pending",
          title: "Pendientes",
          items: filteredTasks.filter((t) => t.status === "pending"),
        },
        {
          status: "in_progress",
          title: "En progreso",
          items: filteredTasks.filter((t) => t.status === "in_progress"),
        },
        {
          status: "completed",
          title: "Completadas",
          items: filteredTasks.filter((t) => t.status === "completed"),
        },
      ],
      [filteredTasks]
    );

  function renderTaskCard(task: Task, compact = false) {
    const due = formatRelativeDueLabel(task.dueDate, today);
    const isCompleted = task.status === "completed";
    return (
      <div
        key={task.id}
        className={cn(
          "group rounded-2xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700",
          isCompleted && "opacity-75"
        )}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() =>
              onUpdateStatus(task, isCompleted ? "pending" : "completed")
            }
            className={cn(
              "mt-0.5 shrink-0 transition",
              isCompleted
                ? "text-emerald-500 hover:text-zinc-400"
                : "text-zinc-400 hover:text-emerald-500"
            )}
            title={
              isCompleted
                ? "Marcar como pendiente"
                : "Marcar como completada"
            }
          >
            {isCompleted ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </button>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h4
                className={cn(
                  "text-sm font-semibold text-zinc-900 dark:text-zinc-100",
                  isCompleted && "line-through text-zinc-500 dark:text-zinc-400"
                )}
              >
                {task.title}
              </h4>

              <div className="flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
                {task.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => onUpdateStatus(task, "in_progress")}
                    className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-sky-500/10 hover:text-sky-600 dark:hover:text-sky-400"
                    title="Mover a En progreso"
                  >
                    <PlayCircle className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  title="Editar tarea"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteTask(task)}
                  className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-600 dark:hover:text-rose-400"
                  title="Eliminar tarea"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {task.description && (
              <p
                className={cn(
                  "mt-1 whitespace-pre-line text-xs leading-relaxed text-zinc-600 dark:text-zinc-400",
                  compact && "line-clamp-3"
                )}
              >
                {task.description}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                  !isCompleted && due.isOverdue
                    ? "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                    : !isCompleted && due.isToday
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                )}
              >
                <Calendar className="h-3 w-3" />
                {task.dueDate} · {due.label}
              </span>

              <span
                className={cn(
                  "rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                  TASK_PRIORITY_META[task.priority].badgeClass
                )}
              >
                Prioridad {TASK_PRIORITY_META[task.priority].label}
              </span>

              {!compact && (
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium",
                    TASK_STATUS_META[task.status].badgeClass
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      TASK_STATUS_META[task.status].dotClass
                    )}
                  />
                  {TASK_STATUS_META[task.status].label}
                </span>
              )}

              {task.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por título, descripción o etiqueta..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as TaskStatus | "all" | "active"
              )
            }
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="all">Todos los estados</option>
            <option value="active">Activas (Pendientes + En progreso)</option>
            <option value="pending">Solo Pendientes</option>
            <option value="in_progress">Solo En progreso</option>
            <option value="completed">Completadas</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) =>
              setPriorityFilter(e.target.value as TaskPriority | "all")
            }
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="all">Todas las prioridades</option>
            <option value="high">Prioridad Alta</option>
            <option value="medium">Prioridad Media</option>
            <option value="low">Prioridad Baja</option>
          </select>
        </div>

        <div className="flex items-center justify-between gap-2 lg:justify-end">
          <div className="inline-flex rounded-xl border border-zinc-200 bg-zinc-50 p-1 dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition",
                viewMode === "list"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              )}
            >
              <List className="h-3.5 w-3.5" />
              Lista
            </button>
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition",
                viewMode === "board"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
              )}
            >
              <Columns3 className="h-3.5 w-3.5" />
              Tablero
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenNewTask}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Nueva tarea
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            No se encontraron tareas con estos filtros
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Crea una nueva tarea pendiente con título, fecha y descripción.
          </p>
          <button
            type="button"
            onClick={onOpenNewTask}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Crear tarea
          </button>
        </div>
      ) : viewMode === "list" ? (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.key} className="space-y-3">
              <div className="flex items-center gap-2">
                <h3
                  className={cn(
                    "text-xs font-bold tracking-wider uppercase",
                    group.tone
                  )}
                >
                  {group.label}
                </h3>
                <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[11px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  {group.items.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {group.items.map((task) => renderTaskCard(task))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {boardColumns.map((col) => (
            <div
              key={col.status}
              className="rounded-2xl border border-zinc-200 bg-zinc-100/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full",
                      TASK_STATUS_META[col.status].dotClass
                    )}
                  />
                  <h3 className="text-xs font-bold tracking-wider text-zinc-700 uppercase dark:text-zinc-300">
                    {col.title}
                  </h3>
                </div>
                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {col.items.length}
                </span>
              </div>
              <div className="space-y-2.5">
                {col.items.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-zinc-300 py-8 text-center text-xs text-zinc-400 dark:border-zinc-800">
                    Sin tareas aquí
                  </p>
                ) : (
                  col.items.map((task) => renderTaskCard(task, true))
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
