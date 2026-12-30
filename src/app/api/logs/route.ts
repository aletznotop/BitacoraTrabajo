import { NextRequest, NextResponse } from "next/server";
import { listActivityLogs } from "@/lib/repositories";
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
    const limitParam = searchParams.get("limit");
    const limit = limitParam ? Number.parseInt(limitParam, 10) : 300;

    const logs = listActivityLogs({
      actor,
      entityType,
      action,
      dateFrom,
      dateTo,
      search,
      limit: Number.isNaN(limit) ? 300 : limit,
    });

    return NextResponse.json({ logs, total: logs.length });
  } catch (error) {
    console.error("GET /api/logs error:", error);
    return NextResponse.json(
      { error: "No se pudo consultar el registro de actividad." },
      { status: 500 }
    );
  }
}
