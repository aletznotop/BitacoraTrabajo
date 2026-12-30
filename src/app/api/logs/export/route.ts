import { NextRequest, NextResponse } from "next/server";
import { formatLocalDate } from "@/lib/date-utils";
import { buildActivityLogsExcel } from "@/lib/excel-export";
import { listActivityLogs, logActivity } from "@/lib/repositories";
import type {
  ActivityAction,
  ActivityActor,
  ActivityEntityType,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const actor = (searchParams.get("actor") ?? "all") as ActivityActor | "all";
    const entityType = (searchParams.get("entityType") ?? "all") as
      | ActivityEntityType
      | "all";
    const action = (searchParams.get("action") ?? "all") as
      | ActivityAction
      | "all";
    const dateFrom = searchParams.get("dateFrom") ?? undefined;
    const dateTo = searchParams.get("dateTo") ?? undefined;
    const search = searchParams.get("search") ?? undefined;

    const logs = listActivityLogs({
      actor,
      entityType,
      action,
      dateFrom,
      dateTo,
      search,
      limit: 5000,
    });

    const buffer = await buildActivityLogsExcel(logs);

    logActivity({
      actor: "web",
      entityType: "report",
      action: "export",
      title: `Registro de actividad exportado a Excel (${logs.length} movimientos)`,
      details: `Filtros -> Módulo: ${entityType} | Origen: ${actor} | Acción: ${action}`,
    });

    const today = formatLocalDate();
    const filename = `bitacora-actividad-${today}.xlsx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("GET /api/logs/export error:", error);
    return NextResponse.json(
      { error: "No se pudo exportar el registro de actividad a Excel." },
      { status: 500 }
    );
  }
}
