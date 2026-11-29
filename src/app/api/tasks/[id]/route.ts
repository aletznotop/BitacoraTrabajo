import { NextRequest, NextResponse } from "next/server";
import { deleteTask, updateTask } from "@/lib/repositories";
import { updateTaskSchema } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de actualización inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const updated = updateTask(id, parsed.data);
    if (!updated) {
      return NextResponse.json(
        { error: "Tarea no encontrada." },
        { status: 404 }
      );
    }

    return NextResponse.json({ task: updated });
  } catch (error) {
    console.error("PATCH /api/tasks/[id] error:", error);
    return NextResponse.json(
      { error: "No se pudo actualizar la tarea." },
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
    const removed = deleteTask(id);
    if (!removed) {
      return NextResponse.json(
        { error: "Tarea no encontrada." },
        { status: 404 }
      );
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("DELETE /api/tasks/[id] error:", error);
    return NextResponse.json(
      { error: "No se pudo eliminar la tarea." },
      { status: 500 }
    );
  }
}
