import { NextRequest, NextResponse } from "next/server";
import { getSettings } from "@/lib/repositories";
import {
  escapeHtml,
  resolveTelegramAppUrl,
  sendTelegramHtml,
  verifyTelegramBot,
} from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      botToken?: string;
      chatId?: string;
      appUrl?: string;
    };
    const settings = getSettings();
    const token = (body.botToken ?? settings.telegramBotToken).trim();
    const chatId = (body.chatId ?? settings.telegramChatId).trim();
    const appUrl = resolveTelegramAppUrl(
      body.appUrl ?? settings.telegramAppUrl
    );

    if (!token || !chatId) {
      return NextResponse.json(
        { error: "Necesitas ingresar tanto el Bot Token como el Chat ID." },
        { status: 400 }
      );
    }

    const bot = await verifyTelegramBot(token);
    const lines = [
      `✅ <b>Conexión exitosa con Bitácora Laboral</b>`,
      ``,
      `Bot activo: @${escapeHtml(bot.username || bot.firstName)}`,
      `Recibirás aquí alertas de tareas próximas a caducar y tus resúmenes semanales con Ollama.`,
      `Escribe /ayuda para ver todos los comandos disponibles.`,
      appUrl
        ? `\n🔗 <a href="${escapeHtml(appUrl)}">Abrir Bitácora</a>`
        : "",
    ].filter(Boolean);

    await sendTelegramHtml(token, chatId, lines.join("\n"));

    return NextResponse.json({
      ok: true,
      bot,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo enviar el mensaje de prueba por Telegram.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
