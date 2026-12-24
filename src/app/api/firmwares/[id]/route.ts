import { NextRequest, NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { getAppRole } from "@/lib/runtime-config";
import { getFirmwareByIdOrSlug, toPublicProfile } from "@/lib/storage";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (getAppRole() === "flasher") {
    return proxyToAdminBackend(`/api/firmwares/${encodeURIComponent(id)}`);
  }

  const profile = await getFirmwareByIdOrSlug(decodeURIComponent(id));
  if (!profile || !profile.enabled) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }

  return NextResponse.json(
    { firmware: toPublicProfile(profile) },
    { headers: { "Cache-Control": "no-store" } }
  );
}
