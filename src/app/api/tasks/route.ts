import { NextRequest, NextResponse } from "next/server";
import { createTask, listTasks } from "@/lib/repositories";
import {
  createTaskSchema,
  type TaskPriority,
  type TaskStatus,
} from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const status = (searchParams.get("status") ?? "all") as
      | TaskStatus
      | "all"
      | "active";
    const priority = (searchParams.get("priority") ?? "all") as
      | TaskPriority
      | "all";
    const search = searchParams.get("search") ?? undefined;

    const tasks = listTasks({ status, priority, search });
    return NextResponse.json({ tasks });
  } catch (error) {
    console.error("GET /api/tasks error:", error);
    return NextResponse.json(
      { error: "Error al listar las tareas." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createTaskSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de tarea inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const task = createTask(parsed.data);
    return NextResponse.json({ task }, { status: 201 });
  } catch (error) {
    console.error("POST /api/tasks error:", error);
    return NextResponse.json(
      { error: "No se pudo crear la tarea." },
      { status: 500 }
    );
  }
}
