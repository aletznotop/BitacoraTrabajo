import cron, { type ScheduledTask } from "node-cron";
import { buildCronExpression, computeNextWeeklyRun } from "./date-utils";
import { getSettings } from "./repositories";
import { generateWeeklySummary } from "./summary-service";
import { sendExpiringTasksNotification } from "./telegram";

interface CronState {
  task: ScheduledTask | null;
  expression: string | null;
  timezone: string | null;
  enabled: boolean;
  isRunningJob: boolean;
  telegramTask: ScheduledTask | null;
  telegramExpression: string | null;
  telegramEnabled: boolean;
}

declare global {
  var __bitacoraCronState: CronState | undefined;
}

function getState(): CronState {
  if (!globalThis.__bitacoraCronState) {
    globalThis.__bitacoraCronState = {
      task: null,
      expression: null,
      timezone: null,
      enabled: false,
      isRunningJob: false,
      telegramTask: null,
      telegramExpression: null,
      telegramEnabled: false,
    };
  }
  return globalThis.__bitacoraCronState;
}

export function stopWeeklyCron(): void {
  const state = getState();
  if (state.task) {
    state.task.stop();
    state.task.destroy();
    state.task = null;
  }
  state.enabled = false;
  state.expression = null;
  state.timezone = null;
}

export function stopTelegramDailyCron(): void {
  const state = getState();
  if (state.telegramTask) {
    state.telegramTask.stop();
    state.telegramTask.destroy();
    state.telegramTask = null;
  }
  state.telegramEnabled = false;
  state.telegramExpression = null;
}

export function syncTelegramDailyCronFromSettings(): {
  enabled: boolean;
  expression: string | null;
} {
  const settings = getSettings();
  const state = getState();

  stopTelegramDailyCron();

  const shouldSchedule =
    settings.telegramEnabled &&
    settings.telegramNotifyExpiring &&
    Boolean(settings.telegramBotToken.trim()) &&
    Boolean(settings.telegramChatId.trim());

  if (!shouldSchedule) {
    return { enabled: false, expression: null };
  }

  const expression = `${settings.telegramDailyMinute} ${settings.telegramDailyHour} * * *`;
  if (!cron.validate(expression)) {
    console.error(`[Bitácora Telegram Cron] Expresión inválida: ${expression}`);
    return { enabled: false, expression: null };
  }

  const timezone = settings.cronTimezone.trim() || undefined;

  const task = cron.schedule(
    expression,
    async () => {
      try {
        const res = await sendExpiringTasksNotification({
          forceWhenEmpty: false,
        });
        console.info(
          `[Bitácora Telegram Cron] Revisión diaria: sent=${res.sent} totalTasks=${res.totalTasks}`
        );
      } catch (err) {
        console.error(
          "[Bitácora Telegram Cron] Error enviando alerta diaria:",
          err
        );
      }
    },
    timezone ? { timezone } : undefined
  );

  state.telegramTask = task;
  state.telegramEnabled = true;
  state.telegramExpression = expression;

  console.info(
    `[Bitácora Telegram Cron] Alertas diarias programadas con "${expression}"${timezone ? ` (${timezone})` : ""}.`
  );

  return { enabled: true, expression };
}

export function syncWeeklyCronFromSettings(): {
  enabled: boolean;
  expression: string | null;
  timezone: string | null;
  nextRunIso: string | null;
} {
  const settings = getSettings();
  const state = getState();

  stopWeeklyCron();
  syncTelegramDailyCronFromSettings();

  if (!settings.cronEnabled) {
    console.info("[Bitácora Cron] Resumen semanal automático desactivado.");
    return {
      enabled: false,
      expression: null,
      timezone: null,
      nextRunIso: null,
    };
  }

  const expression = buildCronExpression(
    settings.cronDayOfWeek,
    settings.cronHour,
    settings.cronMinute
  );

  if (!cron.validate(expression)) {
    console.error(`[Bitácora Cron] Expresión cron inválida: ${expression}`);
    return {
      enabled: false,
      expression: null,
      timezone: null,
      nextRunIso: null,
    };
  }

  const timezone = settings.cronTimezone.trim() || undefined;

  const task = cron.schedule(
    expression,
    async () => {
      if (state.isRunningJob) {
        console.warn(
          "[Bitácora Cron] Ya hay un resumen semanal en curso; se omite esta ejecución."
        );
        return;
      }
      state.isRunningJob = true;
      console.info(
        `[Bitácora Cron] Iniciando resumen semanal automático (${expression})...`
      );
      try {
        const result = await generateWeeklySummary({ triggerSource: "cron" });
        console.info(
          `[Bitácora Cron] Resumen semanal finalizado con estado: ${result.status} (id=${result.id})`
        );
      } catch (err) {
        console.error("[Bitácora Cron] Error ejecutando cron semanal:", err);
      } finally {
        state.isRunningJob = false;
      }
    },
    timezone ? { timezone } : undefined
  );

  state.task = task;
  state.enabled = true;
  state.expression = expression;
  state.timezone = timezone ?? null;

  const nextRunIso = computeNextWeeklyRun(
    settings.cronDayOfWeek,
    settings.cronHour,
    settings.cronMinute
  ).toISOString();

  console.info(
    `[Bitácora Cron] Programado con "${expression}"${timezone ? ` (${timezone})` : ""}. Próxima ejecución estimada: ${nextRunIso}`
  );

  return {
    enabled: true,
    expression,
    timezone: state.timezone,
    nextRunIso,
  };
}

export function getCronRuntimeStatus(): {
  active: boolean;
  expression: string | null;
  timezone: string | null;
  isRunningJob: boolean;
  telegramDailyActive: boolean;
  telegramDailyExpression: string | null;
} {
  const state = getState();
  return {
    active: state.enabled && state.task !== null,
    expression: state.expression,
    timezone: state.timezone,
    isRunningJob: state.isRunningJob,
    telegramDailyActive:
      state.telegramEnabled && state.telegramTask !== null,
    telegramDailyExpression: state.telegramExpression,
  };
}
