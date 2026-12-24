import { NextResponse } from "next/server";
import { getAdminBackendUrl, getAppRole, getFlasherBaseUrl } from "@/lib/runtime-config";
import { getStorageMode } from "@/lib/storage";

export async function GET() {
  const appRole = getAppRole();
  return NextResponse.json(
    {
      ok: true,
      appRole,
      storageMode: getStorageMode(),
      hasFlasherBaseUrl: Boolean(getFlasherBaseUrl()),
      hasAdminBackendUrl: Boolean(getAdminBackendUrl()),
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
