"use client";

import { useMemo, useState } from "react";
import {
  Download,
  FileSpreadsheet,
  Filter,
  Loader2,
  RefreshCw,
  ScrollText,
  Search,
  X,
} from "lucide-react";
import type {
  ActivityAction,
  ActivityActor,
  ActivityEntityType,
  ActivityLog,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface LogsViewProps {
  logs: ActivityLog[];
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNotifyToast: (text: string, tone?: "success" | "error") => void;
}

const ACTOR_META: Record<
  ActivityActor,
  { label: string; badgeClass: string }
> = {
  web: {
    label: "Web",
    badgeClass:
      "bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border-indigo-500/25",
  },
  cron: {
    label: "Cron",
    badgeClass:
      "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
  },
  telegram: {
    label: "Telegram",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  },
  system: {
    label: "Sistema",
    badgeClass:
      "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 border-zinc-500/25",
  },
};

const ENTITY_LABEL: Record<ActivityEntityType, string> = {
  task: "Tareas",
  entry: "Bitácora",
  summary: "Resúmenes IA",
  settings: "Ajustes",
  telegram: "Telegram",
  report: "Reportes",
  system: "Sistema",
};

const ACTION_META: Record<
  ActivityAction,
  { label: string; badgeClass: string }
> = {
  create: {
    label: "Creación",
    badgeClass:
      "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
  update: {
    label: "Actualización",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  delete: {
    label: "Eliminación",
    badgeClass:
      "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  complete: {
    label: "Completada",
    badgeClass:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
  },
  reopen: {
    label: "Reabierta",
    badgeClass:
      "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  },
  generate: {
    label: "Generación IA",
    badgeClass:
      "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
  },
  notify: {
    label: "Notificación",
    badgeClass:
      "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  },
  export: {
    label: "Exportación",
    badgeClass:
      "bg-teal-500/12 text-teal-700 dark:text-teal-300 border-teal-500/25",
  },
  seed: {
    label: "Demo",
    badgeClass:
      "bg-zinc-500/12 text-zinc-700 dark:text-zinc-300 border-zinc-500/25",
  },
  error: {
    label: "Error",
    badgeClass:
      "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
  },
};

export function LogsView({
  logs,
  loading,
  onRefresh,
  onNotifyToast,
}: LogsViewProps) {
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState<ActivityEntityType | "all">(
    "all"
  );
  const [actorFilter, setActorFilter] = useState<ActivityActor | "all">("all");
  const [actionFilter, setActionFilter] = useState<ActivityAction | "all">(
    "all"
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [exporting, setExporting] = useState(false);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((item) => {
      if (entityFilter !== "all" && item.entityType !== entityFilter) {
        return false;
      }
      if (actorFilter !== "all" && item.actor !== actorFilter) return false;
      if (actionFilter !== "all" && item.action !== actionFilter) return false;
      const itemDate = item.createdAt.slice(0, 10);
      if (dateFrom && itemDate < dateFrom) return false;
      if (dateTo && itemDate > dateTo) return false;
      if (q) {
        const hay = `${item.title} ${item.details} ${item.entityType} ${item.actor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, search, entityFilter, actorFilter, actionFilter, dateFrom, dateTo]);

  const hasFilters =
    Boolean(search.trim()) ||
    entityFilter !== "all" ||
    actorFilter !== "all" ||
    actionFilter !== "all" ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  function clearFilters() {
    setSearch("");
    setEntityFilter("all");
    setActorFilter("all");
    setActionFilter("all");
    setDateFrom("");
    setDateTo("");
  }

  async function handleExportExcel() {
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (actorFilter !== "all") params.set("actor", actorFilter);
      if (entityFilter !== "all") params.set("entityType", entityFilter);
      if (actionFilter !== "all") params.set("action", actionFilter);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (search.trim()) params.set("search", search.trim());

      const query = params.toString();
      const res = await fetch(`/api/logs/export${query ? `?${query}` : ""}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("No se pudo generar el archivo Excel.");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disposition = res.headers.get("Content-Disposition") ?? "";
      const match = disposition.match(/filename="([^"]+)"/);
      a.download = match?.[1] ?? "bitacora-actividad.xlsx";
      a.click();
      URL.revokeObjectURL(url);

      onNotifyToast("Registro de actividad exportado a Excel (.xlsx)");
      await onRefresh();
    } catch (err) {
      onNotifyToast(
        err instanceof Error ? err.message : "Error exportando a Excel.",
        "error"
      );
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-indigo-500/12 p-2.5 text-indigo-600 dark:text-indigo-400">
            <ScrollText className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Registro de actividad (Log de movimientos)
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Auditoría automática de cada creación, edición, cierre de tarea,
              anotación, resumen IA, alerta de Telegram y exportación.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Actualizar
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={exporting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500 disabled:opacity-60"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="h-4 w-4" />
            )}
            {exporting ? "Generando Excel..." : "Exportar a Excel (.xlsx)"}
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar movimiento o detalle..."
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:bg-zinc-900"
            />
          </div>

          <select
            value={entityFilter}
            onChange={(e) =>
              setEntityFilter(e.target.value as ActivityEntityType | "all")
            }
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="all">Todos los módulos</option>
            <option value="task">Tareas</option>
            <option value="entry">Bitácora</option>
            <option value="summary">Resúmenes IA</option>
            <option value="telegram">Telegram</option>
            <option value="report">Reportes</option>
            <option value="settings">Ajustes</option>
          </select>

          <select
            value={actorFilter}
            onChange={(e) =>
              setActorFilter(e.target.value as ActivityActor | "all")
            }
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="all">Todos los orígenes</option>
            <option value="web">Web</option>
            <option value="cron">Cron Automático</option>
            <option value="telegram">Telegram</option>
            <option value="system">Sistema</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) =>
              setActionFilter(e.target.value as ActivityAction | "all")
            }
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-medium text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
          >
            <option value="all">Todas las acciones</option>
            <option value="create">Creación</option>
            <option value="update">Actualización</option>
            <option value="complete">Completada</option>
            <option value="reopen">Reabierta</option>
            <option value="delete">Eliminación</option>
            <option value="generate">Generación IA</option>
            <option value="notify">Notificación</option>
            <option value="export">Exportación</option>
            <option value="error">Error</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
              <Filter className="h-3.5 w-3.5" />
              Fechas:
            </span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            />
            <span className="text-zinc-400">a</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs text-zinc-700 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-400"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar filtros
              </button>
            )}
          </div>

          <span className="text-zinc-500 dark:text-zinc-400">
            Mostrando <strong className="text-zinc-800 dark:text-zinc-200">{filteredLogs.length}</strong> de {logs.length} movimientos
          </span>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="space-y-2.5">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-14 animate-pulse rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
            />
          ))}
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-14 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <ScrollText className="mx-auto h-8 w-8 text-zinc-400" />
          <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
            No hay movimientos registrados con estos filtros
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Cada tarea, anotación, resumen IA o notificación quedará registrada
            automáticamente aquí.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
                  <th className="px-4 py-3">Fecha y Hora</th>
                  <th className="px-4 py-3">Origen</th>
                  <th className="px-4 py-3">Módulo</th>
                  <th className="px-4 py-3">Acción</th>
                  <th className="px-4 py-3">Movimiento y Detalles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {filteredLogs.map((item) => {
                  const actor = ACTOR_META[item.actor] ?? ACTOR_META.system;
                  const action = ACTION_META[item.action] ?? ACTION_META.update;
                  return (
                    <tr
                      key={item.id}
                      className="transition hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {new Date(item.createdAt).toLocaleString("es-MX")}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                            actor.badgeClass
                          )}
                        >
                          {actor.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-zinc-700 dark:text-zinc-300">
                        {ENTITY_LABEL[item.entityType] ?? item.entityType}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                            action.badgeClass
                          )}
                        >
                          {action.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.title}
                        </p>
                        {item.details && (
                          <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {item.details}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50 px-4 py-2.5 text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
            <span>
              La exportación a Excel incluye los filtros activos y una hoja de
              resumen estadístico.
            </span>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={exporting}
              className="inline-flex items-center gap-1 font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar .xlsx
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
