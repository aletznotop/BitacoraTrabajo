import { NextRequest, NextResponse } from "next/server";
import { getSettings } from "@/lib/repositories";
import { detectRecentChats, verifyTelegramBot } from "@/lib/telegram";
import {
  stopTelegramBotPolling,
  syncTelegramBotFromSettings,
} from "@/lib/telegram-bot";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      botToken?: string;
    };
    const settings = getSettings();
    const token = (body.botToken ?? settings.telegramBotToken).trim();

    if (!token) {
      return NextResponse.json(
        { error: "Ingresa tu Bot Token de Telegram primero." },
        { status: 400 }
      );
    }

    // Pause active long-polling briefly to prevent Telegram 409 getUpdates conflict
    stopTelegramBotPolling();

    try {
      const bot = await verifyTelegramBot(token);
      const chats = await detectRecentChats(token);
      return NextResponse.json({ bot, chats });
    } finally {
      syncTelegramBotFromSettings();
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo verificar el bot de Telegram.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
