import { NextResponse } from "next/server";
import { getStorageMode } from "@/lib/storage";

export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      storageMode: getStorageMode(),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
