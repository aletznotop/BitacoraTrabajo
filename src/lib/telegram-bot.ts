import { formatLocalDate, formatLocalTime, formatShortDateEs } from "./date-utils";
import {
  createEntry,
  createTask,
  getExpiringTasks,
  getSettings,
  listEntries,
  listSummaries,
  listTasks,
} from "./repositories";
import {
  escapeHtml,
  formatExpiringTasksHtml,
  formatWeeklySummaryHtml,
  registerBotCommands,
  resolveTelegramAppUrl,
  sendTelegramHtml,
} from "./telegram";

interface TelegramPollingState {
  running: boolean;
  abortController: AbortController | null;
  offset: number;
  activeToken: string | null;
  activeChatId: string | null;
}

declare global {
  var __bitacoraTelegramBot: TelegramPollingState | undefined;
}

function getBotState(): TelegramPollingState {
  if (!globalThis.__bitacoraTelegramBot) {
    globalThis.__bitacoraTelegramBot = {
      running: false,
      abortController: null,
      offset: 0,
      activeToken: null,
      activeChatId: null,
    };
  }
  return globalThis.__bitacoraTelegramBot;
}

const CATEGORY_EMOJI = {
  daily: "📝",
  meeting: "👥",
  express_call: "📞",
  idea: "💡",
} as const;

async function handleAuthorizedCommand(
  botToken: string,
  chatId: string,
  rawText: string
): Promise<void> {
  const settings = getSettings();
  const appUrl = resolveTelegramAppUrl(settings.telegramAppUrl);
  const text = rawText.trim();
  const [rawCmd, ...restParts] = text.split(/\s+/);
  const cmd = rawCmd.toLowerCase().split("@")[0];
  const argText = restParts.join(" ").trim();

  if (cmd === "/start" || cmd === "/ayuda" || cmd === "/help") {
    const helpHtml = [
      `👋 <b>Bitácora Laboral — Bot Personal</b>`,
      ``,
      `Comandos disponibles:`,
      `• /caducan — Tareas vencidas y próximas a caducar`,
      `• /pendientes — Lista de todas tus tareas activas`,
      `• /resumen — Ver el último resumen semanal (Ollama)`,
      `• /notas — Últimas 5 anotaciones de tu bitácora`,
      `• <code>/tarea Título de la tarea</code> — Crear tarea pendiente para hoy`,
      `• <code>/nota Texto de la nota</code> — Registrar anotación rápida`,
      appUrl
        ? `\n🔗 <a href="${escapeHtml(appUrl)}">Abrir Bitácora Web</a>`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    await sendTelegramHtml(botToken, chatId, helpHtml);
    return;
  }

  if (cmd === "/caducan" || cmd === "/hoy") {
    const expiring = getExpiringTasks(settings.telegramExpiringDays);
    const html = formatExpiringTasksHtml({
      ...expiring,
      daysAhead: settings.telegramExpiringDays,
      appUrl,
    });
    await sendTelegramHtml(botToken, chatId, html);
    return;
  }

  if (cmd === "/pendientes" || cmd === "/tareas") {
    const active = listTasks({ status: "active" });
    if (active.length === 0) {
      await sendTelegramHtml(
        botToken,
        chatId,
        `✅ <b>Sin tareas pendientes</b>\nNo tienes tareas activas en este momento.`
      );
      return;
    }

    const lines = [
      `📋 <b>Tareas activas (${active.length})</b>\n`,
      ...active.slice(0, 20).map((t) => {
        const icon =
          t.priority === "high" ? "🔴" : t.priority === "medium" ? "🟡" : "⚪";
        const status = t.status === "in_progress" ? " · <i>En progreso</i>" : "";
        return `${icon} <b>${escapeHtml(t.title)}</b>${status}\n    📅 ${t.dueDate}`;
      }),
    ];
    if (active.length > 20) {
      lines.push(`\n... y ${active.length - 20} tarea(s) más.`);
    }
    await sendTelegramHtml(botToken, chatId, lines.join("\n"));
    return;
  }

  if (cmd === "/resumen" || cmd === "/resumenes") {
    const latest = listSummaries(1)[0];
    if (!latest) {
      await sendTelegramHtml(
        botToken,
        chatId,
        `ℹ️ Aún no hay resúmenes semanales generados con Ollama. Genera uno desde la web o espera el Cron semanal.`
      );
      return;
    }
    const html = formatWeeklySummaryHtml(latest, appUrl);
    await sendTelegramHtml(botToken, chatId, html);
    return;
  }

  if (cmd === "/notas" || cmd === "/bitacora") {
    const entries = listEntries({ limit: 5 });
    if (entries.length === 0) {
      await sendTelegramHtml(
        botToken,
        chatId,
        `📓 Aún no hay anotaciones registradas en tu bitácora.`
      );
      return;
    }
    const lines = [
      `📓 <b>Últimas anotaciones (${entries.length})</b>\n`,
      ...entries.map((e) => {
        const emoji = CATEGORY_EMOJI[e.category];
        const preview =
          e.content.length > 160 ? `${e.content.slice(0, 157)}...` : e.content;
        return `${emoji} <b>${escapeHtml(e.title)}</b>\n    🗓 ${formatShortDateEs(e.entryDate)} ${e.entryTime}\n    ${escapeHtml(preview)}`;
      }),
    ];
    await sendTelegramHtml(botToken, chatId, lines.join("\n\n"));
    return;
  }

  if (cmd === "/tarea") {
    if (!argText) {
      await sendTelegramHtml(
        botToken,
        chatId,
        `Uso: <code>/tarea Enviar reporte de avance</code>`
      );
      return;
    }
    const created = createTask({
      title: argText.slice(0, 180),
      description: "Creada vía Telegram",
      dueDate: formatLocalDate(),
      priority: "medium",
      status: "pending",
      tags: ["telegram"],
      actor: "telegram",
    });
    await sendTelegramHtml(
      botToken,
      chatId,
      `✅ <b>Tarea creada</b>\n• <b>${escapeHtml(created.title)}</b>\n• Fecha objetivo: ${created.dueDate}`
    );
    return;
  }

  if (cmd === "/nota") {
    if (!argText) {
      await sendTelegramHtml(
        botToken,
        chatId,
        `Uso: <code>/nota Llamada rápida con cliente sobre despliegue</code>`
      );
      return;
    }
    const now = new Date();
    const title = argText.length > 60 ? `${argText.slice(0, 57)}...` : argText;
    const created = createEntry({
      entryDate: formatLocalDate(now),
      entryTime: formatLocalTime(now),
      category: "daily",
      title,
      content: argText,
      tags: ["telegram"],
      actor: "telegram",
    });
    await sendTelegramHtml(
      botToken,
      chatId,
      `📝 <b>Anotación guardada en tu bitácora</b>\n• ${escapeHtml(created.title)} (${created.entryDate} ${created.entryTime})`
    );
    return;
  }

  await sendTelegramHtml(
    botToken,
    chatId,
    `No reconocí ese comando. Escribe /ayuda para ver las opciones disponibles.`
  );
}

async function pollLoop(botToken: string, authorizedChatId: string) {
  const state = getBotState();

  try {
    await registerBotCommands(botToken);
  } catch (err) {
    console.warn("[Bitácora Telegram] No se pudieron registrar comandos:", err);
  }

  while (state.running && state.activeToken === botToken) {
    const controller = new AbortController();
    state.abortController = controller;

    try {
      const url = `https://api.telegram.org/bot${botToken}/getUpdates?timeout=25&offset=${state.offset}&allowed_updates=${encodeURIComponent(JSON.stringify(["message"]))}`;
      const res = await fetch(url, {
        signal: controller.signal,
        cache: "no-store",
      });

      if (!res.ok) {
        // 409 Conflict happens if another instance or detect-chat polls simultaneously
        await new Promise((r) => setTimeout(r, 4000));
        continue;
      }

      const data = (await res.json()) as {
        ok: boolean;
        result?: Array<{
          update_id: number;
          message?: {
            text?: string;
            chat?: { id: number };
          };
        }>;
      };

      if (!data.ok || !data.result) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }

      for (const update of data.result) {
        state.offset = Math.max(state.offset, update.update_id + 1);
        const msg = update.message;
        if (!msg?.text || !msg.chat?.id) continue;

        const incomingChatId = String(msg.chat.id);
        if (incomingChatId !== authorizedChatId) {
          // Strict security: silently ignore messages from unauthorized chats
          continue;
        }

        try {
          await handleAuthorizedCommand(botToken, incomingChatId, msg.text);
        } catch (cmdErr) {
          console.error("[Bitácora Telegram] Error procesando comando:", cmdErr);
        }
      }
    } catch (err) {
      if (!state.running) break;
      const isAbort = err instanceof Error && err.name === "AbortError";
      if (!isAbort) {
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
}

export function stopTelegramBotPolling(): void {
  const state = getBotState();
  state.running = false;
  state.activeToken = null;
  state.activeChatId = null;
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = null;
  }
}

export function syncTelegramBotFromSettings(): {
  pollingActive: boolean;
} {
  const settings = getSettings();
  const state = getBotState();

  const shouldRun =
    settings.telegramEnabled &&
    settings.telegramBotCommandsEnabled &&
    Boolean(settings.telegramBotToken.trim()) &&
    Boolean(settings.telegramChatId.trim());

  if (!shouldRun) {
    if (state.running) {
      stopTelegramBotPolling();
      console.info("[Bitácora Telegram] Polling de comandos detenido.");
    }
    return { pollingActive: false };
  }

  const token = settings.telegramBotToken.trim();
  const chatId = settings.telegramChatId.trim();

  if (
    state.running &&
    state.activeToken === token &&
    state.activeChatId === chatId
  ) {
    return { pollingActive: true };
  }

  stopTelegramBotPolling();
  state.running = true;
  state.activeToken = token;
  state.activeChatId = chatId;

  console.info(
    `[Bitácora Telegram] Bot interactivo iniciado (autorizado solo para chat ${chatId}).`
  );

  void pollLoop(token, chatId);
  return { pollingActive: true };
}

export function getTelegramBotRuntimeStatus(): { pollingActive: boolean } {
  const state = getBotState();
  return { pollingActive: state.running };
}
