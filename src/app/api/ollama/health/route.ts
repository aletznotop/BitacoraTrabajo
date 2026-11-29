import { NextRequest, NextResponse } from "next/server";
import { checkOllamaHealth } from "@/lib/ollama";
import { getSettings } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const customUrl = request.nextUrl.searchParams.get("baseUrl")?.trim();
    const settings = getSettings();
    const targetUrl = customUrl || settings.ollamaBaseUrl;

    const health = await checkOllamaHealth(targetUrl);
    return NextResponse.json(health);
  } catch (error) {
    console.error("GET /api/ollama/health error:", error);
    return NextResponse.json(
      {
        connected: false,
        baseUrl: "",
        models: [],
        error: "Error interno al verificar conexión con Ollama.",
      },
      { status: 500 }
    );
  }
}
