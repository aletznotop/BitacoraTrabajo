import { NextRequest, NextResponse } from "next/server";
import { generateWeeklySummary } from "@/lib/summary-service";
import { generateSummarySchema } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = generateSummarySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Parámetros inválidos para generar el resumen.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const summary = await generateWeeklySummary(parsed.data);
    const statusCode = summary.status === "success" ? 201 : 502;
    return NextResponse.json({ summary }, { status: statusCode });
  } catch (error) {
    console.error("POST /api/summaries/generate error:", error);
    return NextResponse.json(
      { error: "Error inesperado al generar el resumen semanal." },
      { status: 500 }
    );
  }
}
