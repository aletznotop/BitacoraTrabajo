import { NextResponse } from "next/server";
import { seedDemoData } from "@/lib/repositories";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = seedDemoData();
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("POST /api/seed error:", error);
    return NextResponse.json(
      { error: "No se pudieron cargar los datos de ejemplo." },
      { status: 500 }
    );
  }
}
