export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const [{ syncWeeklyCronFromSettings }, { syncTelegramBotFromSettings }] =
      await Promise.all([import("./lib/cron"), import("./lib/telegram-bot")]);
    syncWeeklyCronFromSettings();
    syncTelegramBotFromSettings();
  }
}
