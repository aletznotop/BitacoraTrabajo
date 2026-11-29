import { NextRequest, NextResponse } from "next/server";
import { getSummaryById } from "@/lib/repositories";
import { sendWeeklySummaryToTelegram } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      summaryId?: string;
    };
    if (!body.summaryId) {
      return NextResponse.json(
        { error: "Falta el ID del resumen a enviar." },
        { status: 400 }
      );
    }

    const summary = getSummaryById(body.summaryId);
    if (!summary) {
      return NextResponse.json(
        { error: "Resumen semanal no encontrado." },
        { status: 404 }
      );
    }

    await sendWeeklySummaryToTelegram(summary);
    return NextResponse.json({ sent: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo enviar el resumen a Telegram.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
