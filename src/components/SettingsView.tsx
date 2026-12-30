"use client";

import { useEffect, useState } from "react";
import {
  BellRing,
  Bot,
  CalendarClock,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  Save,
  Search,
  Send,
  Terminal,
  XCircle,
} from "lucide-react";
import {
  buildCronExpression,
  DAYS_OF_WEEK_ES,
  formatCronScheduleEs,
} from "@/lib/date-utils";
import type { OllamaHealthResult } from "@/lib/ollama";
import type { TelegramBotInfo, TelegramDetectedChat } from "@/lib/telegram";
import type { AppSettings } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface SettingsViewProps {
  settings: AppSettings | null;
  ollamaHealth: OllamaHealthResult | null;
  nextCronRunIso: string | null;
  onSaveSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onTestOllama: (baseUrl: string) => Promise<OllamaHealthResult>;
  onNotifyToast: (text: string, tone?: "success" | "error") => void;
}

export function SettingsView({
  settings,
  ollamaHealth,
  nextCronRunIso,
  onSaveSettings,
  onTestOllama,
  onNotifyToast,
}: SettingsViewProps) {
  // Ollama & Weekly Cron state
  const [ollamaBaseUrl, setOllamaBaseUrl] = useState(
    settings?.ollamaBaseUrl ?? "http://localhost:11434"
  );
  const [ollamaModel, setOllamaModel] = useState(
    settings?.ollamaModel ?? "llama3.2"
  );
  const [customPrompt, setCustomPrompt] = useState(
    settings?.customPrompt ?? ""
  );
  const [cronEnabled, setCronEnabled] = useState(settings?.cronEnabled ?? true);
  const [cronDayOfWeek, setCronDayOfWeek] = useState(
    settings?.cronDayOfWeek ?? 5
  );
  const [cronHour, setCronHour] = useState(settings?.cronHour ?? 18);
  const [cronMinute, setCronMinute] = useState(settings?.cronMinute ?? 0);
  const [cronTimezone, setCronTimezone] = useState(
    settings?.cronTimezone ?? ""
  );

  // Telegram state
  const [telegramEnabled, setTelegramEnabled] = useState(
    settings?.telegramEnabled ?? false
  );
  const [telegramBotToken, setTelegramBotToken] = useState(
    settings?.telegramBotToken ?? ""
  );
  const [showBotToken, setShowBotToken] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState(
    settings?.telegramChatId ?? ""
  );
  const [telegramNotifyExpiring, setTelegramNotifyExpiring] = useState(
    settings?.telegramNotifyExpiring ?? true
  );
  const [telegramExpiringDays, setTelegramExpiringDays] = useState(
    settings?.telegramExpiringDays ?? 2
  );
  const [telegramDailyHour, setTelegramDailyHour] = useState(
    settings?.telegramDailyHour ?? 9
  );
  const [telegramDailyMinute, setTelegramDailyMinute] = useState(
    settings?.telegramDailyMinute ?? 0
  );
  const [telegramNotifySummary, setTelegramNotifySummary] = useState(
    settings?.telegramNotifySummary ?? true
  );
  const [telegramBotCommandsEnabled, setTelegramBotCommandsEnabled] = useState(
    settings?.telegramBotCommandsEnabled ?? true
  );
  const [telegramAppUrl, setTelegramAppUrl] = useState(
    settings?.telegramAppUrl ?? ""
  );

  // UI feedback states
  const [testingOllama, setTestingOllama] = useState(false);
  const [testResult, setTestResult] = useState<OllamaHealthResult | null>(
    ollamaHealth
  );

  const [detectingTelegram, setDetectingTelegram] = useState(false);
  const [detectedBot, setDetectedBot] = useState<TelegramBotInfo | null>(null);
  const [detectedChats, setDetectedChats] = useState<TelegramDetectedChat[]>(
    []
  );
  const [telegramDetectError, setTelegramDetectError] = useState<string | null>(
    null
  );
  const [sendingTestMsg, setSendingTestMsg] = useState(false);
  const [sendingExpiringNow, setSendingExpiringNow] = useState(false);

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setOllamaBaseUrl(settings.ollamaBaseUrl);
    setOllamaModel(settings.ollamaModel);
    setCustomPrompt(settings.customPrompt);
    setCronEnabled(settings.cronEnabled);
    setCronDayOfWeek(settings.cronDayOfWeek);
    setCronHour(settings.cronHour);
    setCronMinute(settings.cronMinute);
    setCronTimezone(settings.cronTimezone);
    setTelegramEnabled(settings.telegramEnabled);
    setTelegramBotToken(settings.telegramBotToken);
    setTelegramChatId(settings.telegramChatId);
    setTelegramNotifyExpiring(settings.telegramNotifyExpiring);
    setTelegramExpiringDays(settings.telegramExpiringDays);
    setTelegramDailyHour(settings.telegramDailyHour);
    setTelegramDailyMinute(settings.telegramDailyMinute);
    setTelegramNotifySummary(settings.telegramNotifySummary);
    setTelegramBotCommandsEnabled(settings.telegramBotCommandsEnabled);
    const currentOrigin =
      typeof window !== "undefined" ? window.location.origin : "";
    const isTailscaleOrigin = currentOrigin.includes(".ts.net");
    setTelegramAppUrl(
      settings.telegramAppUrl || (isTailscaleOrigin ? currentOrigin : "")
    );
  }, [settings]);

  useEffect(() => {
    if (ollamaHealth) setTestResult(ollamaHealth);
  }, [ollamaHealth]);

  async function handleTestOllama() {
    setTestingOllama(true);
    try {
      const res = await onTestOllama(ollamaBaseUrl);
      setTestResult(res);
      if (
        res.connected &&
        res.models.length > 0 &&
        !res.models.some((m) => m.name === ollamaModel)
      ) {
        setOllamaModel(res.models[0].name);
      }
    } finally {
      setTestingOllama(false);
    }
  }

  async function handleDetectTelegram() {
    if (!telegramBotToken.trim()) {
      setTelegramDetectError("Pega primero el Bot Token de @BotFather.");
      return;
    }
    setDetectingTelegram(true);
    setTelegramDetectError(null);
    try {
      const res = await fetch("/api/telegram/detect-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ botToken: telegramBotToken.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setDetectedBot(null);
        setDetectedChats([]);
        setTelegramDetectError(data.error || "No se pudo verificar el bot.");
        return;
      }
      setDetectedBot(data.bot);
      setDetectedChats(data.chats ?? []);
      if (data.chats?.length > 0 && !telegramChatId.trim()) {
        setTelegramChatId(data.chats[0].chatId);
      }
      onNotifyToast(
        data.chats?.length > 0
          ? `Bot @${data.bot.username} verificado y Chat ID detectado`
          : `Bot @${data.bot.username} verificado. Envíale /start y pulsa de nuevo para detectar tu Chat ID.`
      );
    } catch {
      setTelegramDetectError("Error de conexión verificando el bot.");
    } finally {
      setDetectingTelegram(false);
    }
  }

  async function handleSendTelegramTest() {
    setSendingTestMsg(true);
    try {
      const res = await fetch("/api/telegram/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          botToken: telegramBotToken.trim(),
          chatId: telegramChatId.trim(),
          appUrl: telegramAppUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotifyToast(
          data.error || "No se pudo enviar el mensaje de prueba.",
          "error"
        );
        return;
      }
      onNotifyToast("Mensaje de prueba enviado a tu Telegram");
    } catch {
      onNotifyToast("Error de red al enviar prueba a Telegram.", "error");
    } finally {
      setSendingTestMsg(false);
    }
  }

  async function handleSendExpiringNow() {
    setSendingExpiringNow(true);
    try {
      // Save latest Telegram settings before sending alert
      await onSaveSettings({
        telegramEnabled,
        telegramBotToken: telegramBotToken.trim(),
        telegramChatId: telegramChatId.trim(),
        telegramNotifyExpiring,
        telegramExpiringDays,
        telegramDailyHour,
        telegramDailyMinute,
        telegramNotifySummary,
        telegramBotCommandsEnabled,
        telegramAppUrl: telegramAppUrl.trim(),
      });

      const res = await fetch("/api/telegram/notify-expiring", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) {
        onNotifyToast(
          data.error || "No se pudo enviar la alerta de vencimientos.",
          "error"
        );
        return;
      }
      onNotifyToast(
        `Alerta enviada por Telegram (${data.totalTasks} tarea(s) incluidas)`
      );
    } catch {
      onNotifyToast("Error enviando alerta de vencimientos.", "error");
    } finally {
      setSendingExpiringNow(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        ollamaBaseUrl: ollamaBaseUrl.trim(),
        ollamaModel: ollamaModel.trim(),
        customPrompt,
        cronEnabled,
        cronDayOfWeek,
        cronHour,
        cronMinute,
        cronTimezone: cronTimezone.trim(),
        telegramEnabled,
        telegramBotToken: telegramBotToken.trim(),
        telegramChatId: telegramChatId.trim(),
        telegramNotifyExpiring,
        telegramExpiringDays,
        telegramDailyHour,
        telegramDailyMinute,
        telegramNotifySummary,
        telegramBotCommandsEnabled,
        telegramAppUrl: telegramAppUrl.trim(),
      });
    } finally {
      setSaving(false);
    }
  }

  const cronExpression = buildCronExpression(
    cronDayOfWeek,
    cronHour,
    cronMinute
  );
  const timeValue = `${String(cronHour).padStart(2, "0")}:${String(
    cronMinute
  ).padStart(2, "0")}`;
  const telegramTimeValue = `${String(telegramDailyHour).padStart(2, "0")}:${String(
    telegramDailyMinute
  ).padStart(2, "0")}`;

  return (
    <form onSubmit={handleSave} className="mx-auto max-w-3xl space-y-6">
      {/* Ollama Configuration */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start gap-3 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="rounded-xl bg-indigo-500/12 p-2.5 text-indigo-600 dark:text-indigo-400">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
              Conexión con Ollama local
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Todos tus resúmenes se procesan 100% en local usando tu instancia
              de Ollama. Tus datos laborales nunca salen de tu equipo.
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="settings-ollama-url"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              URL de Ollama
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="settings-ollama-url"
                type="url"
                required
                value={ollamaBaseUrl}
                onChange={(e) => setOllamaBaseUrl(e.target.value)}
                placeholder="http://localhost:11434"
                className="flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={handleTestOllama}
                disabled={testingOllama}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                {testingOllama ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlugZap className="h-4 w-4 text-indigo-500" />
                )}
                Probar y detectar modelos
              </button>
            </div>

            {testResult && (
              <div
                className={cn(
                  "mt-2.5 flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs",
                  testResult.connected
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                )}
              >
                {testResult.connected ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Conectado correctamente.{" "}
                    {testResult.models.length > 0
                      ? `${testResult.models.length} modelo(s) detectado(s).`
                      : "Sin modelos instalados aún (ejecuta `ollama pull llama3.2`)."}
                  </>
                ) : (
                  <>
                    <XCircle className="h-4 w-4 shrink-0" />
                    {testResult.error || "No se pudo conectar con Ollama."}
                  </>
                )}
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="settings-ollama-model"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Modelo por defecto
            </label>
            {testResult?.connected && testResult.models.length > 0 ? (
              <select
                id="settings-ollama-model"
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {!testResult.models.some((m) => m.name === ollamaModel) && (
                  <option value={ollamaModel}>{ollamaModel}</option>
                )}
                {testResult.models.map((m) => (
                  <option key={m.name} value={m.name}>
                    {m.name}
                    {m.parameterSize ? ` · ${m.parameterSize}` : ""}
                    {m.size ? ` (${formatBytes(m.size)})` : ""}
                  </option>
                ))}
              </select>
            ) : (
              <input
                id="settings-ollama-model"
                type="text"
                required
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                placeholder="llama3.2"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            )}
          </div>

          <div>
            <label
              htmlFor="settings-custom-prompt"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Instrucciones adicionales para el resumen (opcional)
            </label>
            <textarea
              id="settings-custom-prompt"
              rows={3}
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Ej. Usa tono ejecutivo breve, agrupa los pendientes por cliente y destaca cualquier bloqueo técnico..."
              className="w-full resize-none rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>
        </div>
      </section>

      {/* Weekly Cron Configuration */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-violet-500/12 p-2.5 text-violet-600 dark:text-violet-400">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Cron Semanal Automático
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Genera automáticamente tu resumen semanal de avances y
                pendientes con Ollama sin intervención manual.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label="Activar Cron Semanal Automático"
            aria-checked={cronEnabled}
            onClick={() => setCronEnabled((v) => !v)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors",
              cronEnabled ? "bg-indigo-600" : "bg-zinc-300 dark:bg-zinc-700"
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition",
                cronEnabled ? "translate-x-5" : "translate-x-0"
              )}
            />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <span
              id="settings-cron-day-label"
              className="mb-2 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Día de ejecución
            </span>
            <div
              role="group"
              aria-labelledby="settings-cron-day-label"
              className="grid grid-cols-7 gap-1.5"
            >
              {DAYS_OF_WEEK_ES.map((day) => (
                <button
                  key={day.value}
                  type="button"
                  onClick={() => setCronDayOfWeek(day.value)}
                  className={cn(
                    "rounded-xl border py-2 text-xs font-semibold transition",
                    cronDayOfWeek === day.value
                      ? "border-indigo-500 bg-indigo-600 text-white"
                      : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                  )}
                >
                  {day.short}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-cron-time"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Hora local
              </label>
              <input
                id="settings-cron-time"
                type="time"
                value={timeValue}
                onChange={(e) => {
                  const [hh, mm] = e.target.value.split(":").map(Number);
                  if (!Number.isNaN(hh)) setCronHour(hh);
                  if (!Number.isNaN(mm)) setCronMinute(mm);
                }}
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="settings-cron-tz"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Zona horaria (opcional)
              </label>
              <input
                id="settings-cron-tz"
                type="text"
                value={cronTimezone}
                onChange={(e) => setCronTimezone(e.target.value)}
                placeholder="Vacío = zona horaria del sistema (ej. America/Mexico_City)"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {cronEnabled
                  ? formatCronScheduleEs(cronDayOfWeek, cronHour, cronMinute)
                  : "Ejecución automática desactivada"}
              </span>
              <code className="rounded-md bg-zinc-200/80 px-2 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                {cronExpression}
              </code>
            </div>
            {cronEnabled && nextCronRunIso && (
              <p className="mt-1.5 text-zinc-500 dark:text-zinc-400">
                Próxima ejecución estimada:{" "}
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  {new Date(nextCronRunIso).toLocaleString("es-MX")}
                </span>
              </p>
            )}
            {settings?.lastCronRunAt && (
              <p className="mt-1 text-zinc-500 dark:text-zinc-400">
                Última ejecución Cron:{" "}
                {new Date(settings.lastCronRunAt).toLocaleString("es-MX")} (
                {settings.lastCronStatus})
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Telegram Bot & Notifications */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-sky-500/12 p-2.5 text-sky-600 dark:text-sky-400">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                Notificaciones y Bot de Telegram
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Recibe alertas de tareas a punto de caducar, tus resúmenes
                semanales de Ollama y consulta/crea tareas directo desde tu chat
                privado de Telegram.
              </p>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-label="Activar Notificaciones y Bot de Telegram"
            aria-checked={telegramEnabled}
            onClick={() => setTelegramEnabled((v) => !v)}
            className={cn(
              "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors",
              telegramEnabled ? "bg-sky-600" : "bg-zinc-300 dark:bg-zinc-700"
            )}
          >
            <span
              className={cn(
                "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition",
                telegramEnabled ? "translate-x-5" : "translate-x-0"
              )}
            />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          {/* Bot Token */}
          <div>
            <label
              htmlFor="settings-telegram-token"
              className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              Bot Token (de @BotFather)
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <input
                  id="settings-telegram-token"
                  type={showBotToken ? "text" : "password"}
                  value={telegramBotToken}
                  onChange={(e) => setTelegramBotToken(e.target.value)}
                  placeholder="123456789:AAH..."
                  autoComplete="off"
                  className="w-full rounded-xl border border-zinc-300 bg-white py-2.5 pr-10 pl-3.5 font-mono text-sm text-zinc-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => setShowBotToken((v) => !v)}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  title={showBotToken ? "Ocultar token" : "Mostrar token"}
                >
                  {showBotToken ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={handleDetectTelegram}
                disabled={detectingTelegram}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                {detectingTelegram ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4 text-sky-500" />
                )}
                Verificar y detectar Chat ID
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Tip: abre tu bot en Telegram, envíale <code>/start</code> y pulsa
              &ldquo;Verificar y detectar Chat ID&rdquo; para llenarlo
              automáticamente.
            </p>

            {telegramDetectError && (
              <div className="mt-2 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-700 dark:text-rose-300">
                <XCircle className="h-4 w-4 shrink-0" />
                {telegramDetectError}
              </div>
            )}

            {detectedBot && (
              <div className="mt-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2 font-medium">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  Bot verificado: @{detectedBot.username || detectedBot.firstName}
                </div>
                {detectedChats.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detectedChats.map((chat) => (
                      <button
                        key={chat.chatId}
                        type="button"
                        onClick={() => setTelegramChatId(chat.chatId)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1 text-[11px] font-medium transition",
                          telegramChatId === chat.chatId
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-emerald-500/30 bg-white/80 text-emerald-800 hover:bg-white dark:bg-zinc-900 dark:text-emerald-200"
                        )}
                      >
                        Usar: {chat.displayName} ({chat.chatId})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chat ID + Private App URL */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settings-telegram-chat-id"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tu Chat ID autorizado
              </label>
              <input
                id="settings-telegram-chat-id"
                type="text"
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="Ej. 123456789"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-sm text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>

            <div>
              <label
                htmlFor="settings-telegram-app-url"
                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Enlace a tu Bitácora (ej. URL Tailscale)
              </label>
              <input
                id="settings-telegram-app-url"
                type="url"
                value={telegramAppUrl}
                onChange={(e) => setTelegramAppUrl(e.target.value)}
                placeholder="https://tu-equipo.tailnet.ts.net"
                className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-xs text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </div>
          </div>

          {/* Daily Expiring Alerts Config */}
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="settings-telegram-notify-expiring"
                  className="cursor-pointer text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Alerta diaria de tareas vencidas y próximas a caducar
                </label>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Revisa tus tareas activas todos los días y te avisa solo si hay
                  vencidas o próximas a vencer.
                </p>
              </div>
              <input
                id="settings-telegram-notify-expiring"
                type="checkbox"
                checked={telegramNotifyExpiring}
                onChange={(e) => setTelegramNotifyExpiring(e.target.checked)}
                className="h-4 w-4 rounded accent-sky-600"
              />
            </div>

            {telegramNotifyExpiring && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="settings-telegram-daily-time"
                    className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Hora del recordatorio diario
                  </label>
                  <input
                    id="settings-telegram-daily-time"
                    type="time"
                    value={telegramTimeValue}
                    onChange={(e) => {
                      const [hh, mm] = e.target.value.split(":").map(Number);
                      if (!Number.isNaN(hh)) setTelegramDailyHour(hh);
                      if (!Number.isNaN(mm)) setTelegramDailyMinute(mm);
                    }}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label
                    htmlFor="settings-telegram-expiring-days"
                    className="mb-1 block text-[11px] font-medium text-zinc-600 dark:text-zinc-400"
                  >
                    Avisar con anticipación de
                  </label>
                  <select
                    id="settings-telegram-expiring-days"
                    value={telegramExpiringDays}
                    onChange={(e) =>
                      setTelegramExpiringDays(Number(e.target.value))
                    }
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 outline-none focus:border-sky-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  >
                    <option value={0}>Solo vencidas y las de hoy</option>
                    <option value={1}>1 día antes (hasta mañana)</option>
                    <option value={2}>2 días antes</option>
                    <option value={3}>3 días antes</option>
                    <option value={5}>5 días antes</option>
                    <option value={7}>7 días antes (toda la semana)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Weekly Summary Auto-Send & Interactive Commands */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div>
                <label
                  htmlFor="settings-telegram-notify-summary"
                  className="cursor-pointer text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Enviar resumen semanal IA
                </label>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Manda el reporte de Ollama a Telegram cuando corre el Cron
                  semanal.
                </p>
              </div>
              <input
                id="settings-telegram-notify-summary"
                type="checkbox"
                checked={telegramNotifySummary}
                onChange={(e) => setTelegramNotifySummary(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-sky-600"
              />
            </div>

            <div className="flex items-start justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div>
                <label
                  htmlFor="settings-telegram-bot-commands"
                  className="cursor-pointer text-xs font-semibold text-zinc-800 dark:text-zinc-200"
                >
                  Comandos interactivos del bot
                </label>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  Responde únicamente a tu Chat ID autorizado (sin abrir puertos
                  públicos).
                </p>
              </div>
              <input
                id="settings-telegram-bot-commands"
                type="checkbox"
                checked={telegramBotCommandsEnabled}
                onChange={(e) =>
                  setTelegramBotCommandsEnabled(e.target.checked)
                }
                className="mt-0.5 h-4 w-4 rounded accent-sky-600"
              />
            </div>
          </div>

          {telegramBotCommandsEnabled && (
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/6 p-3.5 text-[11px] text-zinc-700 dark:text-zinc-300">
              <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300">
                <Terminal className="h-3.5 w-3.5" />
                Comandos que podrás escribirle a tu bot en Telegram:
              </p>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                <span>
                  <code>/caducan</code> — Tareas vencidas y próximas
                </span>
                <span>
                  <code>/pendientes</code> — Todas tus tareas activas
                </span>
                <span>
                  <code>/resumen</code> — Último resumen semanal IA
                </span>
                <span>
                  <code>/notas</code> — Últimas 5 anotaciones
                </span>
                <span>
                  <code>/tarea Texto</code> — Crear tarea para hoy
                </span>
                <span>
                  <code>/nota Texto</code> — Guardar nota diaria
                </span>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSendTelegramTest}
                disabled={
                  sendingTestMsg ||
                  !telegramBotToken.trim() ||
                  !telegramChatId.trim()
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
              >
                {sendingTestMsg ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5 text-sky-500" />
                )}
                Enviar mensaje de prueba
              </button>

              <button
                type="button"
                onClick={handleSendExpiringNow}
                disabled={
                  sendingExpiringNow ||
                  !telegramBotToken.trim() ||
                  !telegramChatId.trim()
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/15 disabled:opacity-50 dark:text-sky-300"
              >
                {sendingExpiringNow ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <BellRing className="h-3.5 w-3.5" />
                )}
                Enviar alerta de vencimientos ahora
              </button>
            </div>

            {settings?.lastTelegramNotifyAt && (
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Último envío:{" "}
                {new Date(settings.lastTelegramNotifyAt).toLocaleString("es-MX")}{" "}
                ({settings.lastTelegramStatus})
              </span>
            )}
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-500 disabled:opacity-60"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? "Guardando ajustes..." : "Guardar configuración"}
        </button>
      </div>
    </form>
  );
}
