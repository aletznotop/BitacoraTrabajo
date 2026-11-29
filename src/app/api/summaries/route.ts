import { NextResponse } from "next/server";
import { listSummaries } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const summaries = listSummaries(50);
    return NextResponse.json({ summaries });
  } catch (error) {
    console.error("GET /api/summaries error:", error);
    return NextResponse.json(
      { error: "No se pudo cargar el historial de resúmenes." },
      { status: 500 }
    );
  }
}
