import { formatShortDateEs } from "./date-utils";
import {
  getExpiringTasks,
  getSettings,
  logActivity,
  updateSettings,
} from "./repositories";
import type { Task, WeeklySummary } from "./types";
import { cleanMarkdownReport } from "./utils";

const TELEGRAM_API_BASE = "https://api.telegram.org";
const MAX_MESSAGE_LEN = 3900;

export interface TelegramBotInfo {
  id: number;
  username: string;
  firstName: string;
}

export interface TelegramDetectedChat {
  chatId: string;
  displayName: string;
  username?: string;
  lastMessageText?: string;
}

export function resolveTelegramAppUrl(configuredUrl?: string): string {
  const envFallback = process.env.TELEGRAM_APP_URL?.trim() || "";
  const candidate = (configuredUrl ?? "").trim();
  const isLocalOrLan =
    /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
      candidate
    );
  if (!candidate || (isLocalOrLan && envFallback)) {
    return envFallback;
  }
  return candidate;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Converts basic Markdown (headings, bold, bullets, inline code) into
 * Telegram-safe HTML without breaking on arbitrary characters.
 */
export function markdownToTelegramHtml(markdown: string): string {
  const escaped = escapeHtml(cleanMarkdownReport(markdown));
  return escaped
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (/^#{1,3}\s+/.test(trimmed)) {
        const heading = trimmed.replace(/^#{1,3}\s+/, "");
        return `\n<b>${heading}</b>`;
      }
      if (/^[-*]\s+/.test(trimmed)) {
        return `• ${trimmed.replace(/^[-*]\s+/, "")}`;
      }
      return line;
    })
    .join("\n")
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function splitTelegramMessage(
  text: string,
  maxLen = MAX_MESSAGE_LEN
): string[] {
  if (text.length <= maxLen) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > maxLen) {
    let splitIdx = remaining.lastIndexOf("\n\n", maxLen);
    if (splitIdx < maxLen * 0.4) {
      splitIdx = remaining.lastIndexOf("\n", maxLen);
    }
    if (splitIdx < maxLen * 0.4) {
      splitIdx = maxLen;
    }
    chunks.push(remaining.slice(0, splitIdx).trim());
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining.length > 0) {
    chunks.push(remaining);
  }
  return chunks;
}

async function telegramApiCall<T>(
  botToken: string,
  method: string,
  payload?: Record<string, unknown>,
  timeoutMs = 15_000
): Promise<T> {
  const token = botToken.trim();
  if (!token) {
    throw new Error("El Bot Token de Telegram no está configurado.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${TELEGRAM_API_BASE}/bot${token}/${method}`, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: controller.signal,
      cache: "no-store",
    });

    const data = (await res.json()) as {
      ok: boolean;
      result?: T;
      description?: string;
      error_code?: number;
    };

    if (!res.ok || !data.ok) {
      throw new Error(
        data.description || `Error de Telegram API (HTTP ${res.status})`
      );
    }

    return data.result as T;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error(`Tiempo de espera agotado al contactar con Telegram (${method}).`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyTelegramBot(
  botToken: string
): Promise<TelegramBotInfo> {
  const me = await telegramApiCall<{
    id: number;
    username?: string;
    first_name?: string;
  }>(botToken, "getMe");

  return {
    id: me.id,
    username: me.username ?? "",
    firstName: me.first_name ?? "Bot",
  };
}

export async function detectRecentChats(
  botToken: string
): Promise<TelegramDetectedChat[]> {
  const updates = await telegramApiCall<
    Array<{
      update_id: number;
      message?: {
        text?: string;
        chat?: {
          id: number;
          first_name?: string;
          last_name?: string;
          username?: string;
          title?: string;
        };
      };
    }>
  >(botToken, "getUpdates", { limit: 20, timeout: 0 });

  const seen = new Map<string, TelegramDetectedChat>();

  for (const upd of updates) {
    const chat = upd.message?.chat;
    if (!chat) continue;
    const chatId = String(chat.id);
    const displayName =
      chat.title ||
      [chat.first_name, chat.last_name].filter(Boolean).join(" ") ||
      chat.username ||
      chatId;

    seen.set(chatId, {
      chatId,
      displayName,
      username: chat.username,
      lastMessageText: upd.message?.text,
    });
  }

  return Array.from(seen.values()).reverse();
}

export async function sendTelegramHtml(
  botToken: string,
  chatId: string,
  htmlText: string
): Promise<void> {
  const cleanChatId = chatId.trim();
  if (!cleanChatId) {
    throw new Error("El Chat ID de Telegram no está configurado.");
  }

  const chunks = splitTelegramMessage(htmlText);
  for (const chunk of chunks) {
    await telegramApiCall(botToken, "sendMessage", {
      chat_id: cleanChatId,
      text: chunk,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });
  }
}

export async function registerBotCommands(botToken: string): Promise<void> {
  await telegramApiCall(botToken, "setMyCommands", {
    commands: [
      { command: "caducan", description: "Tareas vencidas y próximas a vencer" },
      { command: "pendientes", description: "Todas tus tareas activas" },
      { command: "resumen", description: "Último resumen semanal con Ollama" },
      { command: "notas", description: "Últimas 5 anotaciones de tu bitácora" },
      { command: "tarea", description: "Crear tarea rápida: /tarea <título>" },
      { command: "nota", description: "Guardar nota diaria: /nota <texto>" },
      { command: "ayuda", description: "Mostrar ayuda de comandos" },
    ],
  });
}

const PRIORITY_ICON = {
  high: "🔴",
  medium: "🟡",
  low: "⚪",
} as const;

function formatTaskBullet(task: Task): string {
  const icon = PRIORITY_ICON[task.priority];
  const statusTag = task.status === "in_progress" ? " <i>(En progreso)</i>" : "";
  return `${icon} <b>${escapeHtml(task.title)}</b>${statusTag}\n    📅 ${task.dueDate}`;
}

export function formatExpiringTasksHtml(params: {
  overdue: Task[];
  dueToday: Task[];
  upcoming: Task[];
  daysAhead: number;
  appUrl?: string;
}): string {
  const { overdue, dueToday, upcoming, daysAhead, appUrl } = params;
  const total = overdue.length + dueToday.length + upcoming.length;

  if (total === 0) {
    return (
      `✅ <b>Bitácora Laboral — Todo al día</b>\n\n` +
      `No tienes tareas vencidas ni próximas a caducar en los próximos ${daysAhead} día(s).`
    );
  }

  const lines: string[] = [
    `⏰ <b>Bitácora Laboral — Alerta de vencimientos</b>`,
    `Tienes <b>${total}</b> tarea(s) por atender:`,
  ];

  if (overdue.length > 0) {
    lines.push(`\n🚨 <b>Vencidas (${overdue.length})</b>`);
    lines.push(...overdue.map(formatTaskBullet));
  }

  if (dueToday.length > 0) {
    lines.push(`\n🔥 <b>Vencen hoy (${dueToday.length})</b>`);
    lines.push(...dueToday.map(formatTaskBullet));
  }

  if (upcoming.length > 0) {
    lines.push(
      `\n📆 <b>Próximas a caducar (próx. ${daysAhead} días · ${upcoming.length})</b>`
    );
    lines.push(...upcoming.map(formatTaskBullet));
  }

  if (appUrl?.trim()) {
    lines.push(`\n🔗 <a href="${escapeHtml(appUrl.trim())}">Abrir Bitácora</a>`);
  }

  return lines.join("\n");
}

export function formatWeeklySummaryHtml(
  summary: WeeklySummary,
  appUrl?: string
): string {
  const header =
    `✨ <b>${escapeHtml(summary.title)}</b>\n` +
    `📅 ${formatShortDateEs(summary.weekStart)} – ${formatShortDateEs(summary.weekEnd)} · 🤖 <code>${escapeHtml(summary.model)}</code>\n` +
    `📊 Completadas: <b>${summary.stats.tasksCompleted}</b> | En progreso: <b>${summary.stats.tasksInProgress}</b> | Pendientes: <b>${summary.stats.tasksPending}</b> | Reuniones: <b>${summary.stats.meetings}</b> | Llamadas: <b>${summary.stats.expressCalls}</b>\n`;

  const body = markdownToTelegramHtml(summary.summaryMarkdown);
  const footer = appUrl?.trim()
    ? `\n\n🔗 <a href="${escapeHtml(appUrl.trim())}">Ver completo en Bitácora</a>`
    : "";

  return `${header}\n${body}${footer}`;
}

export async function sendExpiringTasksNotification(options?: {
  forceWhenEmpty?: boolean;
}): Promise<{
  sent: boolean;
  totalTasks: number;
  reason?: string;
}> {
  const settings = getSettings();
  if (!settings.telegramBotToken || !settings.telegramChatId) {
    throw new Error(
      "Configura primero el Bot Token y el Chat ID en Ajustes de Telegram."
    );
  }

  const expiring = getExpiringTasks(settings.telegramExpiringDays);
  const totalTasks =
    expiring.overdue.length +
    expiring.dueToday.length +
    expiring.upcoming.length;

  if (totalTasks === 0 && !options?.forceWhenEmpty) {
    return {
      sent: false,
      totalTasks: 0,
      reason: "Sin tareas vencidas ni próximas a caducar.",
    };
  }

  const html = formatExpiringTasksHtml({
    ...expiring,
    daysAhead: settings.telegramExpiringDays,
    appUrl: resolveTelegramAppUrl(settings.telegramAppUrl),
  });

  try {
    await sendTelegramHtml(
      settings.telegramBotToken,
      settings.telegramChatId,
      html
    );
    updateSettings({
      lastTelegramNotifyAt: new Date().toISOString(),
      lastTelegramStatus: `ok (${totalTasks} tareas)`,
    });
    logActivity({
      actor: options?.forceWhenEmpty ? "web" : "cron",
      entityType: "telegram",
      action: "notify",
      title: `Alerta de vencimientos enviada por Telegram`,
      details: `${totalTasks} tarea(s) reportadas (${expiring.overdue.length} vencidas, ${expiring.dueToday.length} hoy, ${expiring.upcoming.length} próximas)`,
    });
    return { sent: true, totalTasks };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Error enviando Telegram";
    updateSettings({
      lastTelegramNotifyAt: new Date().toISOString(),
      lastTelegramStatus: `error: ${msg}`,
    });
    logActivity({
      actor: options?.forceWhenEmpty ? "web" : "cron",
      entityType: "telegram",
      action: "error",
      title: "Error enviando alerta de vencimientos por Telegram",
      details: msg,
    });
    throw err;
  }
}

export async function sendWeeklySummaryToTelegram(
  summary: WeeklySummary,
  actor: "web" | "cron" = "web"
): Promise<void> {
  const settings = getSettings();
  if (!settings.telegramBotToken || !settings.telegramChatId) {
    throw new Error(
      "Configura primero el Bot Token y el Chat ID en Ajustes de Telegram."
    );
  }

  const html = formatWeeklySummaryHtml(
    summary,
    resolveTelegramAppUrl(settings.telegramAppUrl)
  );
  await sendTelegramHtml(
    settings.telegramBotToken,
    settings.telegramChatId,
    html
  );
  updateSettings({
    lastTelegramNotifyAt: new Date().toISOString(),
    lastTelegramStatus: `ok (resumen ${summary.weekStart})`,
  });
  logActivity({
    actor,
    entityType: "telegram",
    entityId: summary.id,
    action: "notify",
    title: `Resumen semanal enviado por Telegram: ${summary.title}`,
    details: `Periodo: ${summary.weekStart} a ${summary.weekEnd} | Modelo: ${summary.model}`,
  });
}
