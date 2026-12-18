import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { createFirmware, listFirmwares } from "@/lib/storage";
import { parseBoardType, parseEspConfigFromForm, parseUnoConfigFromForm } from "@/lib/form-parse";
import { detectFirmwareConfig } from "@/lib/firmware-detect";

export async function GET(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const firmwares = await listFirmwares();
  return NextResponse.json({ firmwares });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "Firmware name is required." }, { status: 400 });
    }

    const version = String(form.get("version") ?? "1.0.0").trim();
    const slug = form.has("slug") ? String(form.get("slug")).trim() : undefined;
    const description = String(form.get("description") ?? "").trim();
    const enabled = form.get("enabled") !== "false";

    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Firmware file is required." }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const fileBuffer = Buffer.from(arrayBuffer);

    const rawBoard = form.get("boardType");
    const detected = detectFirmwareConfig(file.name, fileBuffer);
    const boardType = rawBoard ? parseBoardType(rawBoard) : detected.boardType;

    const created = await createFirmware({
      name,
      slug,
      version,
      description,
      boardType,
      enabled,
      fileName: file.name,
      fileBuffer,
      espConfig:
        boardType === "esp32"
          ? rawBoard
            ? parseEspConfigFromForm(form)
            : detected.espConfig
          : undefined,
      unoConfig:
        boardType === "arduino-uno"
          ? rawBoard
            ? parseUnoConfigFromForm(form)
            : detected.unoConfig
          : undefined,
    });

    return NextResponse.json({ firmware: created }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create firmware.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
