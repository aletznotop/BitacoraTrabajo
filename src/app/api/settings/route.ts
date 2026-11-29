import { NextRequest, NextResponse } from "next/server";
import { getCronRuntimeStatus, syncWeeklyCronFromSettings } from "@/lib/cron";
import { computeNextWeeklyRun } from "@/lib/date-utils";
import { getSettings, updateSettings } from "@/lib/repositories";
import {
  getTelegramBotRuntimeStatus,
  syncTelegramBotFromSettings,
} from "@/lib/telegram-bot";
import { updateSettingsSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = getSettings();
    const cronRuntime = getCronRuntimeStatus();
    const telegramBotRuntime = getTelegramBotRuntimeStatus();
    const nextCronRunIso = settings.cronEnabled
      ? computeNextWeeklyRun(
          settings.cronDayOfWeek,
          settings.cronHour,
          settings.cronMinute
        ).toISOString()
      : null;

    return NextResponse.json({
      settings,
      cronRuntime,
      telegramBotRuntime,
      nextCronRunIso,
    });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json(
      { error: "No se pudieron leer los ajustes." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Ajustes inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = updateSettings(parsed.data);
    const syncInfo = syncWeeklyCronFromSettings();
    const telegramBotRuntime = syncTelegramBotFromSettings();
    const cronRuntime = getCronRuntimeStatus();

    return NextResponse.json({
      settings: updated,
      cronRuntime,
      telegramBotRuntime,
      nextCronRunIso: syncInfo.nextRunIso,
    });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json(
      { error: "No se pudieron guardar los ajustes." },
      { status: 500 }
    );
  }
}
