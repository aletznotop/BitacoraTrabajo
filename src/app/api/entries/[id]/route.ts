import { NextRequest, NextResponse } from "next/server";
import { deleteEntry, updateEntry } from "@/lib/repositories";
import { updateEntrySchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de actualización inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = updateEntry(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Anotación no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ entry: updated });
  } catch (error) {
    console.error("PATCH /api/entries/[id] error:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar la anotación." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const removed = deleteEntry(id);
    if (!removed) {
      return NextResponse.json(
        { error: "Anotación no encontrada." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/entries/[id] error:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la anotación." },
      { status: 500 }
    );
  }
}
