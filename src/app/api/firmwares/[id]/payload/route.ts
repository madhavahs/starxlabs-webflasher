import { NextRequest, NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { getAppRole } from "@/lib/runtime-config";
import { getFirmwareByIdOrSlug, readFirmwareBytes, readFirmwareStream } from "@/lib/storage";
import { FlashPayloadResponse } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (getAppRole() === "flasher") {
    return proxyToAdminBackend(
      `/api/firmwares/${encodeURIComponent(id)}/payload`,
      req.nextUrl.search
    );
  }

  const profile = await getFirmwareByIdOrSlug(decodeURIComponent(id));
  if (!profile || !profile.enabled) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }

  const wantsRaw =
    req.nextUrl.searchParams.get("raw") === "1" ||
    req.headers.get("accept")?.includes("application/octet-stream");

  try {
    if (wantsRaw) {
      const stream = await readFirmwareStream(profile);
      const headers: Record<string, string> = {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(profile.fileSize),
        "X-Firmware-Id": profile.id,
        "X-Board-Type": profile.boardType,
        "X-File-Format": profile.fileFormat,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
      };
      if (profile.espConfig) {
        headers["X-Esp-Config"] = JSON.stringify(profile.espConfig);
      }
      if (profile.unoConfig) {
        headers["X-Uno-Config"] = JSON.stringify(profile.unoConfig);
      }
      return new NextResponse(stream, { status: 200, headers });
    }

    const bytes = await readFirmwareBytes(profile);
    const payload: FlashPayloadResponse = {
      id: profile.id,
      boardType: profile.boardType,
      fileFormat: profile.fileFormat,
      dataBase64: bytes.toString("base64"),
      espConfig: profile.espConfig,
      unoConfig: profile.unoConfig,
    };

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Firmware binary could not be loaded." }, { status: 500 });
  }
}
