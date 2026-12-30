import { NextRequest, NextResponse } from "next/server";
import { getWeekRange } from "@/lib/date-utils";
import { generateWeeklyBitacoraPdf } from "@/lib/pdf-report";
import { logActivity } from "@/lib/repositories";

export const dynamic = "force-dynamic";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const defaults = getWeekRange(new Date());
    const rawStart = searchParams.get("weekStart")?.trim();
    const rawEnd = searchParams.get("weekEnd")?.trim();

    const weekStart = rawStart && DATE_RE.test(rawStart) ? rawStart : defaults.weekStart;
    const weekEnd = rawEnd && DATE_RE.test(rawEnd) ? rawEnd : defaults.weekEnd;

    const pdfBytes = await generateWeeklyBitacoraPdf({ weekStart, weekEnd });

    logActivity({
      actor: "web",
      entityType: "report",
      action: "export",
      title: `Bitácora semanal descargada en PDF (${weekStart} a ${weekEnd})`,
      details: `Tamaño: ${Math.round(pdfBytes.byteLength / 1024)} KB`,
    });

    const filename = `bitacora-semanal-${weekStart}-a-${weekEnd}.pdf`;
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/reports/weekly-pdf error:", error);
    return NextResponse.json(
      { error: "No se pudo generar el PDF de la bitácora semanal." },
      { status: 500 }
    );
  }
}
