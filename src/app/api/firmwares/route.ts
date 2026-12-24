import { NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { getAppRole } from "@/lib/runtime-config";
import { listFirmwares, toPublicProfile } from "@/lib/storage";

export async function GET() {
  if (getAppRole() === "flasher") {
    return proxyToAdminBackend("/api/firmwares");
  }

  const firmwares = (await listFirmwares())
    .filter((fw) => fw.enabled)
    .map(toPublicProfile);

  return NextResponse.json(
    { firmwares },
    { headers: { "Cache-Control": "no-store" } }
  );
}
