import { NextResponse } from "next/server";
import { sendExpiringTasksNotification } from "@/lib/telegram";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await sendExpiringTasksNotification({
      forceWhenEmpty: true,
    });
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "No se pudo enviar la alerta de vencimientos.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
