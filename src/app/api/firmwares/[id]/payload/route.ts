import { NextRequest, NextResponse } from "next/server";
import { getFirmwareByIdOrSlug, readFirmwareBytes } from "@/lib/storage";
import { FlashPayloadResponse } from "@/lib/types";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  const profile = await getFirmwareByIdOrSlug(decodeURIComponent(id));
  if (!profile || !profile.enabled) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }

  try {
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
