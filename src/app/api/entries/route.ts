import { NextRequest, NextResponse } from "next/server";
import {
  precheckOllamaForEntry,
  shouldAutoSummarizeEntry,
  summarizeEntryInBackground,
  type OllamaPrecheckResult,
} from "@/lib/entry-ai-service";
import { createEntry, listEntries, logActivity } from "@/lib/repositories";
import { createEntrySchema, type EntryCategory } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const category = (searchParams.get("category") ?? "all") as
      | EntryCategory
      | "all";
    const dateFrom = searchParams.get("dateFrom") ?? undefined;
    const dateTo = searchParams.get("dateTo") ?? undefined;
    const search = searchParams.get("search") ?? undefined;

    const entries = listEntries({ category, dateFrom, dateTo, search });
    return NextResponse.json({ entries });
  } catch (error) {
    console.error("GET /api/entries error:", error);
    return NextResponse.json(
      { error: "Error al listar las anotaciones." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Datos de anotación inválidos.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const autoAi = shouldAutoSummarizeEntry(parsed.data.category);
    let aiPrecheck: OllamaPrecheckResult | null = null;
    let initialAiStatus: "none" | "pending" | "skipped" = "none";
    let initialAiError: string | null = null;

    if (autoAi) {
      aiPrecheck = await precheckOllamaForEntry();
      if (aiPrecheck.available) {
        initialAiStatus = "pending";
      } else {
        initialAiStatus = "skipped";
        initialAiError =
          aiPrecheck.reason || "Ollama no está corriendo en este momento.";
      }
    }

    const entry = createEntry({
      ...parsed.data,
      aiStatus: initialAiStatus,
      aiError: initialAiError,
    });

    if (autoAi && aiPrecheck?.available) {
      // Fire-and-forget in background ONLY on initial creation (never on PATCH updates)
      void summarizeEntryInBackground(entry.id, aiPrecheck.model);
    } else if (autoAi && aiPrecheck && !aiPrecheck.available) {
      logActivity({
        actor: "system",
        entityType: "entry",
        entityId: entry.id,
        action: "notify",
        title: `Guardada sin análisis IA (Ollama no disponible): ${entry.title}`,
        details: aiPrecheck.reason || "Ollama desconectado",
      });
    }

    return NextResponse.json({ entry, aiPrecheck }, { status: 201 });
  } catch (error) {
    console.error("POST /api/entries error:", error);
    return NextResponse.json(
      { error: "No se pudo guardar la anotación." },
      { status: 500 }
    );
  }
}
