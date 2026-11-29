import { NextResponse } from "next/server";
import { getCronRuntimeStatus } from "@/lib/cron";
import { getDashboardOverview } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const overview = getDashboardOverview();
    const cronStatus = getCronRuntimeStatus();
    return NextResponse.json({
      ...overview,
      cronRuntime: cronStatus,
    });
  } catch (error) {
    console.error("GET /api/overview error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el resumen del tablero." },
      { status: 500 }
    );
  }
}
