import { NextRequest, NextResponse } from "next/server";
import { deleteSummary } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const removed = deleteSummary(id);
    if (!removed) {
      return NextResponse.json(
        { error: "Resumen no encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/summaries/[id] error:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar el resumen." },
      { status: 500 }
    );
  }
}
