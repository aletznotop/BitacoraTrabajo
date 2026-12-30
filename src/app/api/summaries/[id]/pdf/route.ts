import { NextRequest, NextResponse } from "next/server";
import { generateWeeklyBitacoraPdf } from "@/lib/pdf-report";
import { getSummaryById, logActivity } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const summary = getSummaryById(id);
    if (!summary) {
      return NextResponse.json(
        { error: "Resumen semanal no encontrado." },
        { status: 404 }
      );
    }

    const pdfBytes = await generateWeeklyBitacoraPdf({
      weekStart: summary.weekStart,
      weekEnd: summary.weekEnd,
      summary,
    });

    logActivity({
      actor: "web",
      entityType: "report",
      entityId: summary.id,
      action: "export",
      title: `PDF semanal descargado: ${summary.title}`,
      details: `Periodo: ${summary.weekStart} a ${summary.weekEnd} | Modelo: ${summary.model}`,
    });

    const filename = `bitacora-semanal-${summary.weekStart}-a-${summary.weekEnd}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/summaries/[id]/pdf error:", error);
    return NextResponse.json(
      { error: "No se pudo generar el PDF del resumen semanal." },
      { status: 500 }
    );
  }
}
