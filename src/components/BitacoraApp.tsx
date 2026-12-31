"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpenText,
  CheckCircle2,
  CheckSquare,
  Info,
  LayoutDashboard,
  Menu,
  Moon,
  NotebookPen,
  Plus,
  RefreshCw,
  ScrollText,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { formatLocalDate } from "@/lib/date-utils";
import type { OllamaHealthResult } from "@/lib/ollama";
import type {
  ActivityLog,
  AppSettings,
  DashboardOverview,
  EntryAiStatus,
  EntryCategory,
  JournalEntry,
  Task,
  TaskStatus,
  WeeklySummary,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { DashboardView } from "./DashboardView";
import { EntryModal, type EntryFormValues } from "./EntryModal";
import { JournalView } from "./JournalView";
import { LogsView } from "./LogsView";
import { SettingsView } from "./SettingsView";
import { SummariesView } from "./SummariesView";
import { TaskModal, type TaskFormValues } from "./TaskModal";
import { TasksView } from "./TasksView";

type TabId =
  | "dashboard"
  | "tasks"
  | "journal"
  | "summaries"
  | "logs"
  | "settings";

type AlertTone = "success" | "info" | "warning" | "error";

interface ToastMessage {
  id: number;
  text: string;
  detail?: string;
  tone: AlertTone;
}

interface AppAlert {
  id: number;
  tone: AlertTone;
  title: string;
  detail?: string;
  createdAt: string;
  read: boolean;
  goToTab?: TabId;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "dashboard", label: "Resumen", icon: LayoutDashboard },
  { id: "tasks", label: "Tareas pendientes", icon: CheckSquare },
  { id: "journal", label: "Bitácora diaria", icon: NotebookPen },
  { id: "summaries", label: "Resúmenes IA", icon: Sparkles },
  { id: "logs", label: "Actividad / Logs", icon: ScrollText },
  { id: "settings", label: "Ajustes & Cron", icon: Settings },
];

export function BitacoraApp() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [summaries, setSummaries] = useState<WeeklySummary[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [nextCronRunIso, setNextCronRunIso] = useState<string | null>(null);
  const [ollamaHealth, setOllamaHealth] = useState<OllamaHealthResult | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Modals
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [taskPrefill, setTaskPrefill] =
    useState<Partial<TaskFormValues> | null>(null);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<JournalEntry | null>(null);
  const [entryDefaultCategory, setEntryDefaultCategory] =
    useState<EntryCategory>("daily");

  // Toast & Notification Center
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [alerts, setAlerts] = useState<AppAlert[]>([]);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertsPopoverRef = useRef<HTMLDivElement | null>(null);
  const prevEntryAiStatusRef = useRef<Map<string, EntryAiStatus>>(new Map());
  const alertSeqRef = useRef(0);

  const showToast = useCallback(
    (text: string, tone: AlertTone = "success", detail?: string) => {
      alertSeqRef.current += 1;
      const id = Date.now() + alertSeqRef.current;
      setToast({ id, text, detail, tone });
      const durationMs =
        tone === "error" || tone === "warning" ? 6500 : 4200;
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, durationMs);
    },
    []
  );

  const pushAlert = useCallback(
    (
      tone: AlertTone,
      title: string,
      detail?: string,
      goToTab: TabId = "journal"
    ) => {
      alertSeqRef.current += 1;
      const id = Date.now() + alertSeqRef.current;
      const now = new Date();
      const createdAt = now.toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setAlerts((prev) =>
        [
          {
            id,
            tone,
            title,
            detail,
            createdAt,
            read: false,
            goToTab,
          },
          ...prev,
        ].slice(0, 30)
      );
    },
    []
  );

  const detectAiTransitions = useCallback(
    (nextEntries: JournalEntry[]) => {
      const prevMap = prevEntryAiStatusRef.current;
      let anyTransition = false;

      for (const entry of nextEntries) {
        const prevStatus = prevMap.get(entry.id);
        if (prevStatus === "pending" && entry.aiStatus === "done") {
          anyTransition = true;
          const title = `Resumen IA listo: "${entry.title}"`;
          const detail = entry.aiModel
            ? `Procesado con ${entry.aiModel}. Ya puedes verlo en tu Bitácora.`
            : "Ya puedes verlo en tu Bitácora.";
          showToast(title, "success", detail);
          pushAlert("success", title, detail, "journal");
        } else if (prevStatus === "pending" && entry.aiStatus === "error") {
          anyTransition = true;
          const title = `Error al resumir "${entry.title}"`;
          const detail =
            entry.aiError ||
            "Ollama devolvió un error al procesar esta anotación.";
          showToast(title, "error", detail);
          pushAlert("error", title, detail, "journal");
        }
      }

      const nextMap = new Map<string, EntryAiStatus>();
      for (const entry of nextEntries) {
        nextMap.set(entry.id, entry.aiStatus);
      }
      prevEntryAiStatusRef.current = nextMap;
      return anyTransition;
    },
    [pushAlert, showToast]
  );

  useEffect(() => {
    if (!alertsOpen) return;
    function handleOutsideClick(event: MouseEvent) {
      if (
        alertsPopoverRef.current &&
        !alertsPopoverRef.current.contains(event.target as Node)
      ) {
        setAlertsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [alertsOpen]);

  useEffect(() => {
    setDarkMode(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("bitacora-theme", next ? "dark" : "light");
    } catch {
      // ignore
    }
  }

  const checkOllama = useCallback(async (baseUrl?: string) => {
    const query = baseUrl ? `?baseUrl=${encodeURIComponent(baseUrl)}` : "";
    const res = await fetch(`/api/ollama/health${query}`, {
      cache: "no-store",
    });
    const data = (await res.json()) as OllamaHealthResult;
    setOllamaHealth(data);
    return data;
  }, []);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    try {
      const [ovRes, tasksRes, entriesRes, sumRes, setRes, logsRes] =
        await Promise.all([
          fetch("/api/overview", { cache: "no-store" }),
          fetch("/api/tasks", { cache: "no-store" }),
          fetch("/api/entries", { cache: "no-store" }),
          fetch("/api/summaries", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
          fetch("/api/logs?limit=300", { cache: "no-store" }),
        ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (tasksRes.ok) {
        const data = await tasksRes.json();
        setTasks(data.tasks ?? []);
      }
      if (entriesRes.ok) {
        const data = await entriesRes.json();
        const nextEntries = (data.entries ?? []) as JournalEntry[];
        detectAiTransitions(nextEntries);
        setEntries(nextEntries);
      }
      if (sumRes.ok) {
        const data = await sumRes.json();
        setSummaries(data.summaries ?? []);
      }
      if (setRes.ok) {
        const data = await setRes.json();
        setSettings(data.settings ?? null);
        setNextCronRunIso(data.nextCronRunIso ?? null);
      }
      if (logsRes.ok) {
        const data = await logsRes.json();
        setLogs(data.logs ?? []);
      }
    } catch {
      showToast("Error al sincronizar los datos locales.", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [detectAiTransitions, showToast]);

  useEffect(() => {
    loadAll(false);
    checkOllama().catch(() => {});
  }, [loadAll, checkOllama]);

  // Poll quietly every 3.5s while any meeting/express call has an AI summary running in background
  const hasPendingEntryAi = entries.some((e) => e.aiStatus === "pending");
  useEffect(() => {
    if (!hasPendingEntryAi) return;
    const timer = setInterval(async () => {
      try {
        const [entriesRes, logsRes] = await Promise.all([
          fetch("/api/entries", { cache: "no-store" }),
          fetch("/api/logs?limit=300", { cache: "no-store" }),
        ]);
        if (entriesRes.ok) {
          const data = await entriesRes.json();
          const nextEntries = (data.entries ?? []) as JournalEntry[];
          const transitioned = detectAiTransitions(nextEntries);
          setEntries(nextEntries);
          if (transitioned) {
            fetch("/api/overview", { cache: "no-store" })
              .then((r) => (r.ok ? r.json() : null))
              .then((ov) => {
                if (ov) setOverview(ov);
              })
              .catch(() => {});
          }
        }
        if (logsRes.ok) {
          const data = await logsRes.json();
          setLogs(data.logs ?? []);
        }
      } catch {
        // ignore transient polling errors
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [hasPendingEntryAi, detectAiTransitions]);

  // --- Task Handlers ---
  async function handleSaveTask(values: TaskFormValues, taskId?: string) {
    const url = taskId ? `/api/tasks/${taskId}` : "/api/tasks";
    const method = taskId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "No se pudo guardar la tarea.");
    }
    showToast(taskId ? "Tarea actualizada" : "Tarea creada");
    await loadAll(true);
  }

  async function handleUpdateTaskStatus(task: Task, status: TaskStatus) {
    const res = await fetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      showToast("No se pudo cambiar el estado de la tarea.", "error");
      return;
    }
    showToast(
      status === "completed"
        ? "Tarea marcada como completada"
        : "Estado de tarea actualizado"
    );
    await loadAll(true);
  }

  async function handleDeleteTask(task: Task) {
    const res = await fetch(`/api/tasks/${task.id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("No se pudo eliminar la tarea.", "error");
      return;
    }
    showToast("Tarea eliminada");
    await loadAll(true);
  }

  // --- Journal Entry Handlers ---
  async function handleSaveEntry(values: EntryFormValues, entryId?: string) {
    const url = entryId ? `/api/entries/${entryId}` : "/api/entries";
    const method = entryId ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "No se pudo guardar la anotación.");
    }

    const savedEntry = data.entry as JournalEntry | undefined;
    const aiPrecheck = data.aiPrecheck as
      | { available: boolean; model?: string; reason?: string }
      | null
      | undefined;

    if (entryId) {
      showToast("Anotación actualizada", "success");
    } else if (savedEntry?.aiStatus === "skipped") {
      const title = `Guardada sin análisis IA: "${savedEntry.title}"`;
      const detail =
        aiPrecheck?.reason ||
        savedEntry.aiError ||
        "Ollama no está corriendo. Puedes analizarla después con el botón Analizar ahora.";
      showToast(title, "warning", detail);
      pushAlert("warning", title, detail, "journal");
      checkOllama().catch(() => {});
    } else if (savedEntry?.aiStatus === "pending") {
      prevEntryAiStatusRef.current.set(savedEntry.id, "pending");
      const title = `Guardada · Ollama analizando "${savedEntry.title}"`;
      const detail = aiPrecheck?.model
        ? `Modelo: ${aiPrecheck.model}. Te avisaremos aquí al terminar.`
        : "Procesando en segundo plano. Te avisaremos al terminar.";
      showToast(title, "info", detail);
      pushAlert("info", title, detail, "journal");
    } else {
      showToast("Anotación guardada", "success");
    }

    await loadAll(true);
  }

  async function handleRetryEntryAi(entry: JournalEntry) {
    try {
      const res = await fetch(`/api/entries/${entry.id}/summarize`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 503) {
        const title = `Ollama no está corriendo`;
        const detail =
          data.error ||
          "Enciende Ollama local para poder analizar esta anotación.";
        showToast(title, "warning", detail);
        pushAlert("warning", title, detail, "journal");
        checkOllama().catch(() => {});
        await loadAll(true);
        return;
      }

      if (!res.ok) {
        const title = `No se pudo analizar "${entry.title}"`;
        const detail = data.error || "Error al iniciar análisis con Ollama.";
        showToast(title, "error", detail);
        pushAlert("error", title, detail, "journal");
        return;
      }

      prevEntryAiStatusRef.current.set(entry.id, "pending");
      const title = `Análisis IA iniciado: "${entry.title}"`;
      const detail = data.aiPrecheck?.model
        ? `Procesando con ${data.aiPrecheck.model}. Te avisaremos al terminar.`
        : "Ollama está analizando esta nota en segundo plano.";
      showToast(title, "info", detail);
      pushAlert("info", title, detail, "journal");
      await loadAll(true);
    } catch {
      showToast("Error de red al conectar con el servidor.", "error");
    }
  }

  async function handleDeleteEntry(entry: JournalEntry) {
    const res = await fetch(`/api/entries/${entry.id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("No se pudo eliminar la anotación.", "error");
      return;
    }
    showToast("Anotación eliminada");
    await loadAll(true);
  }

  function handleConvertEntryToTask(entry: JournalEntry) {
    setEditingTask(null);
    setTaskPrefill({
      title: `Seguimiento: ${entry.title}`,
      description: [entry.actionItems || entry.content].filter(Boolean).join("\n"),
      dueDate: formatLocalDate(),
      priority: "medium",
      status: "pending",
      tags: entry.tags,
      sourceEntryId: entry.id,
    });
    setTaskModalOpen(true);
  }

  // --- Summary Handlers ---
  async function handleGenerateSummary(params: {
    weekStart: string;
    weekEnd: string;
    model?: string;
  }): Promise<WeeklySummary | null> {
    try {
      const res = await fetch("/api/summaries/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...params, triggerSource: "manual" }),
      });
      const data = await res.json();
      await loadAll(true);

      if (!res.ok) {
        showToast(
          data.summary?.errorMessage ||
            data.error ||
            "No se pudo generar el resumen con Ollama.",
          "error"
        );
        return data.summary ?? null;
      }

      showToast("Resumen semanal generado con Ollama");
      return data.summary ?? null;
    } catch {
      showToast("Error de red al invocar Ollama.", "error");
      return null;
    }
  }

  async function handleDeleteSummary(id: string) {
    const res = await fetch(`/api/summaries/${id}`, { method: "DELETE" });
    if (!res.ok) {
      showToast("No se pudo eliminar el resumen.", "error");
      return;
    }
    showToast("Resumen eliminado");
    await loadAll(true);
  }

  async function handleSendSummaryToTelegram(id: string) {
    const res = await fetch("/api/telegram/send-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ summaryId: id }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      showToast(
        data.error || "Configura tu Bot de Telegram en Ajustes primero.",
        "error"
      );
      return;
    }
    showToast("Resumen enviado a tu Telegram");
    await loadAll(true);
  }

  async function handleDownloadWeeklyPdf(params: {
    weekStart: string;
    weekEnd: string;
    summaryId?: string;
  }) {
    try {
      const url = params.summaryId
        ? `/api/summaries/${params.summaryId}/pdf`
        : `/api/reports/weekly-pdf?weekStart=${encodeURIComponent(
            params.weekStart
          )}&weekEnd=${encodeURIComponent(params.weekEnd)}`;

      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "No se pudo generar el PDF semanal.");
      }

      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = `bitacora-semanal-${params.weekStart}-a-${params.weekEnd}.pdf`;
      a.click();
      URL.revokeObjectURL(objUrl);

      showToast("Bitácora semanal descargada en PDF");
      await loadAll(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Error descargando el PDF.",
        "error"
      );
    }
  }

  // --- Settings Handlers ---
  async function handleSaveSettings(patch: Partial<AppSettings>) {
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "No se pudieron guardar los ajustes.", "error");
      return;
    }
    setSettings(data.settings);
    setNextCronRunIso(data.nextCronRunIso ?? null);
    showToast("Ajustes guardados y Cron sincronizado");
    await loadAll(true);
    checkOllama(data.settings.ollamaBaseUrl).catch(() => {});
  }

  async function handleSeedDemo() {
    const res = await fetch("/api/seed", { method: "POST" });
    if (!res.ok) {
      showToast("No se pudieron cargar los datos de ejemplo.", "error");
      return;
    }
    showToast("Datos de ejemplo cargados correctamente");
    await loadAll(true);
  }

  const unreadAlertsCount = alerts.filter((a) => !a.read).length;

  const pendingBadgeCount =
    (overview?.counts.pending ?? 0) + (overview?.counts.inProgress ?? 0);

  const pageTitle =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? "Bitácora";

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
          <BookOpenText className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Bitácora Laboral
          </h1>
          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
            Personal · Local + Ollama
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={cn(
                "flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100"
              )}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {item.id === "tasks" && pendingBadgeCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    active
                      ? "bg-white/20 text-white"
                      : "bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
                  )}
                >
                  {pendingBadgeCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Ollama & Cron Status Footer */}
      <div className="border-t border-zinc-200 p-4 dark:border-zinc-800">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-700 dark:text-zinc-300">
              Ollama local
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px]">
              <span
                className={cn(
                  "h-2 w-2 rounded-full",
                  ollamaHealth?.connected ? "bg-emerald-500" : "bg-amber-500"
                )}
              />
              <span className="text-zinc-500 dark:text-zinc-400">
                {ollamaHealth?.connected ? "En línea" : "Sin conexión"}
              </span>
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
            {settings?.ollamaModel || "llama3.2"}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label="Cerrar menú lateral"
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-68 max-w-[80vw] bg-white shadow-2xl dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-4 right-4 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              aria-label="Cerrar menú"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/85 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 lg:hidden dark:border-zinc-700 dark:text-zinc-300"
              aria-label="Abrir menú"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h2 className="text-base font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
              {pageTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingEntry(null);
                setEntryDefaultCategory("daily");
                setEntryModalOpen(true);
              }}
              className="hidden items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 sm:inline-flex"
            >
              <NotebookPen className="h-3.5 w-3.5 text-indigo-500" />
              Anotar
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTask(null);
                setTaskPrefill(null);
                setTaskModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Tarea</span>
            </button>

            <button
              type="button"
              onClick={() => loadAll(true)}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title="Actualizar"
            >
              <RefreshCw
                className={cn("h-4 w-4", refreshing && "animate-spin")}
              />
            </button>

            {/* Notification Center Bell */}
            <div ref={alertsPopoverRef} className="relative">
              <button
                type="button"
                aria-label="Centro de avisos"
                aria-expanded={alertsOpen}
                onClick={() => {
                  const next = !alertsOpen;
                  setAlertsOpen(next);
                  if (next) {
                    setAlerts((prev) =>
                      prev.map((item) => ({ ...item, read: true }))
                    );
                  }
                }}
                className="relative rounded-xl border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                title="Avisos de Ollama y guardado"
              >
                <Bell className="h-4 w-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-bold text-white shadow-xs">
                    {unreadAlertsCount > 9 ? "9+" : unreadAlertsCount}
                  </span>
                )}
              </button>

              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:w-96 dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
                    <div>
                      <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        Centro de avisos
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Estado de guardado y análisis con Ollama
                      </p>
                    </div>
                    {alerts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAlerts([])}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                      >
                        <Trash2 className="h-3 w-3" />
                        Limpiar
                      </button>
                    )}
                  </div>

                  {alerts.length === 0 ? (
                    <div className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                      Sin avisos recientes en esta sesión. Aquí verás cuando
                      Ollama termine un resumen o si detectamos algún error.
                    </div>
                  ) : (
                    <ul className="max-h-80 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-800">
                      {alerts.map((alert) => (
                        <li
                          key={alert.id}
                          className="flex items-start gap-2.5 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                        >
                          {alert.tone === "success" && (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                          )}
                          {alert.tone === "info" && (
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                          )}
                          {alert.tone === "warning" && (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                          )}
                          {alert.tone === "error" && (
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {alert.title}
                              </p>
                              <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                                {alert.createdAt}
                              </span>
                            </div>
                            {alert.detail && (
                              <p className="mt-0.5 text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400">
                                {alert.detail}
                              </p>
                            )}
                            {alert.goToTab && activeTab !== alert.goToTab && (
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveTab(alert.goToTab ?? "journal");
                                  setAlertsOpen(false);
                                }}
                                className="mt-1.5 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                Ver en Bitácora →
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-zinc-200 p-2 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              title={darkMode ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </header>

        {/* Workspace Container */}
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6 lg:p-8">
          {activeTab === "dashboard" && (
            <DashboardView
              overview={overview}
              ollamaConnected={ollamaHealth?.connected ?? false}
              onNavigate={setActiveTab}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskPrefill(null);
                setTaskModalOpen(true);
              }}
              onOpenNewEntry={(cat = "daily") => {
                setEditingEntry(null);
                setEntryDefaultCategory(cat);
                setEntryModalOpen(true);
              }}
              onQuickCreateTask={(vals) => handleSaveTask(vals)}
              onToggleTaskComplete={(t) =>
                handleUpdateTaskStatus(
                  t,
                  t.status === "completed" ? "pending" : "completed"
                )
              }
              onSeedDemo={handleSeedDemo}
            />
          )}

          {activeTab === "tasks" && (
            <TasksView
              tasks={tasks}
              loading={loading}
              onOpenNewTask={() => {
                setEditingTask(null);
                setTaskPrefill(null);
                setTaskModalOpen(true);
              }}
              onEditTask={(t) => {
                setEditingTask(t);
                setTaskPrefill(null);
                setTaskModalOpen(true);
              }}
              onUpdateStatus={handleUpdateTaskStatus}
              onDeleteTask={handleDeleteTask}
            />
          )}

          {activeTab === "journal" && (
            <JournalView
              entries={entries}
              loading={loading}
              onQuickCreateEntry={(vals) => handleSaveEntry(vals)}
              onOpenNewEntry={(cat = "daily") => {
                setEditingEntry(null);
                setEntryDefaultCategory(cat);
                setEntryModalOpen(true);
              }}
              onEditEntry={(entry) => {
                setEditingEntry(entry);
                setEntryModalOpen(true);
              }}
              onDeleteEntry={handleDeleteEntry}
              onRetryEntryAi={handleRetryEntryAi}
              onConvertEntryToTask={handleConvertEntryToTask}
              onDownloadWeeklyPdf={handleDownloadWeeklyPdf}
            />
          )}

          {activeTab === "summaries" && (
            <SummariesView
              summaries={summaries}
              settings={settings}
              ollamaHealth={ollamaHealth}
              loading={loading}
              onGenerateSummary={handleGenerateSummary}
              onDeleteSummary={handleDeleteSummary}
              onSendSummaryToTelegram={handleSendSummaryToTelegram}
              onDownloadWeeklyPdf={handleDownloadWeeklyPdf}
              onRefreshOllama={() => checkOllama().then(() => {})}
              onOpenSettings={() => setActiveTab("settings")}
            />
          )}

          {activeTab === "logs" && (
            <LogsView
              logs={logs}
              loading={loading}
              onRefresh={() => loadAll(true)}
              onNotifyToast={showToast}
            />
          )}

          {activeTab === "settings" && (
            <SettingsView
              settings={settings}
              ollamaHealth={ollamaHealth}
              nextCronRunIso={nextCronRunIso}
              onSaveSettings={handleSaveSettings}
              onTestOllama={checkOllama}
              onNotifyToast={showToast}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <TaskModal
        open={taskModalOpen}
        editingTask={editingTask}
        prefill={taskPrefill}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
          setTaskPrefill(null);
        }}
        onSave={handleSaveTask}
      />

      <EntryModal
        open={entryModalOpen}
        editingEntry={editingEntry}
        defaultCategory={entryDefaultCategory}
        onClose={() => {
          setEntryModalOpen(false);
          setEditingEntry(null);
        }}
        onSave={handleSaveEntry}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "fixed right-5 bottom-5 z-50 flex max-w-md items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur-md transition dark:shadow-black/40",
            toast.tone === "success" &&
              "border-emerald-500/35 bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100",
            toast.tone === "info" &&
              "border-indigo-500/35 bg-white text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100",
            toast.tone === "warning" &&
              "border-amber-500/45 bg-amber-50 text-amber-950 dark:bg-zinc-900 dark:text-amber-100",
            toast.tone === "error" &&
              "border-rose-500/45 bg-rose-50 text-rose-950 dark:bg-zinc-900 dark:text-rose-100"
          )}
        >
          {toast.tone === "success" && (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          )}
          {toast.tone === "info" && (
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
          )}
          {toast.tone === "warning" && (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          )}
          {toast.tone === "error" && (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug">{toast.text}</p>
            {toast.detail && (
              <p className="mt-0.5 text-xs opacity-80">{toast.detail}</p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Cerrar aviso"
            className="rounded-md p-0.5 opacity-60 transition hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
