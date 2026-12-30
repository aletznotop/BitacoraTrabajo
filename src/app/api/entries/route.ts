import { NextRequest, NextResponse } from "next/server";
import {
  shouldAutoSummarizeEntry,
  summarizeEntryInBackground,
} from "@/lib/entry-ai-service";
import { createEntry, listEntries } from "@/lib/repositories";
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
    const entry = createEntry({
      ...parsed.data,
      aiStatus: autoAi ? "pending" : "none",
    });

    if (autoAi) {
      // Fire-and-forget in background ONLY on initial creation (never on PATCH updates)
      void summarizeEntryInBackground(entry.id);
    }

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    console.error("POST /api/entries error:", error);
    return NextResponse.json(
      { error: "No se pudo guardar la anotación." },
      { status: 500 }
    );
  }
}
