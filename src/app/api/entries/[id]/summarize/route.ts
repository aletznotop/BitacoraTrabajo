import { NextRequest, NextResponse } from "next/server";
import {
  precheckOllamaForEntry,
  shouldAutoSummarizeEntry,
  summarizeEntryInBackground,
} from "@/lib/entry-ai-service";
import { getEntryById, saveEntryAiResult } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const entry = getEntryById(id);
    if (!entry) {
      return NextResponse.json(
        { error: "Anotación no encontrada." },
        { status: 404 }
      );
    }

    if (!shouldAutoSummarizeEntry(entry.category)) {
      return NextResponse.json(
        {
          error:
            "El resumen automático aplica solo para Reuniones y Llamadas express.",
        },
        { status: 400 }
      );
    }

    if (entry.aiStatus === "pending") {
      return NextResponse.json({ entry, alreadyRunning: true }, { status: 202 });
    }

    const precheck = await precheckOllamaForEntry();
    if (!precheck.available) {
      const skipped = saveEntryAiResult(entry.id, {
        status: "skipped",
        error: precheck.reason || "Ollama no está corriendo.",
      });
      return NextResponse.json(
        {
          error:
            precheck.reason ||
            "Ollama no está corriendo. Enciéndelo antes de analizar.",
          entry: skipped,
          aiPrecheck: precheck,
        },
        { status: 503 }
      );
    }

    const pending = saveEntryAiResult(entry.id, {
      status: "pending",
      error: null,
    });

    void summarizeEntryInBackground(entry.id, precheck.model);

    return NextResponse.json(
      { entry: pending, aiPrecheck: precheck },
      { status: 202 }
    );
  } catch (error) {
    console.error("POST /api/entries/[id]/summarize error:", error);
    return NextResponse.json(
      { error: "No se pudo iniciar el análisis con Ollama." },
      { status: 500 }
    );
  }
}
