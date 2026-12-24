import { NextRequest, NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { getAppRole } from "@/lib/runtime-config";
import {
  getFirmwareByIdOrSlug,
  getFirmwareVariant,
  readFirmwareBytes,
  readFirmwareStream,
} from "@/lib/storage";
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

  const variantId = req.nextUrl.searchParams.get("variant");
  const variant = variantId ? getFirmwareVariant(profile, variantId) : null;
  if (variantId && !variant) {
    return NextResponse.json({ error: "Selected firmware file not found." }, { status: 404 });
  }

  const boardType = variant?.boardType ?? profile.boardType;
  const fileFormat = variant?.fileFormat ?? profile.fileFormat;
  const fileSize = variant?.fileSize ?? profile.fileSize;
  const espConfig = variant ? variant.espConfig : profile.espConfig;
  const unoConfig = variant ? variant.unoConfig : profile.unoConfig;

  const wantsRaw =
    req.nextUrl.searchParams.get("raw") === "1" ||
    req.headers.get("accept")?.includes("application/octet-stream");

  try {
    if (wantsRaw) {
      const stream = await readFirmwareStream(profile, variant);
      const headers: Record<string, string> = {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(fileSize),
        "X-Firmware-Id": profile.id,
        "X-Board-Type": boardType,
        "X-File-Format": fileFormat,
        "Cache-Control": "no-store, no-cache, must-revalidate, private",
        "X-Content-Type-Options": "nosniff",
      };
      if (espConfig) {
        headers["X-Esp-Config"] = JSON.stringify(espConfig);
      }
      if (unoConfig) {
        headers["X-Uno-Config"] = JSON.stringify(unoConfig);
      }
      return new NextResponse(stream, { status: 200, headers });
    }

    const bytes = await readFirmwareBytes(profile, variant);
    const payload: FlashPayloadResponse = {
      id: profile.id,
      boardType,
      fileFormat,
      dataBase64: bytes.toString("base64"),
      espConfig,
      unoConfig,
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
