import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { detectFirmwareConfig } from "@/lib/firmware-detect";
import { parseBoardType, parseEspConfigFromForm, parseUnoConfigFromForm } from "@/lib/form-parse";
import { addFirmwareVariant, getFirmwareById } from "@/lib/storage";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function POST(req: NextRequest, context: RouteContext) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await getFirmwareById(id);
  if (!existing) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }

  try {
    const form = await req.formData();
    const label = String(form.get("label") ?? "").trim();
    if (!label) {
      return NextResponse.json({ error: "File name / label is required." }, { status: 400 });
    }

    const blobPathname = form.has("blobPathname")
      ? String(form.get("blobPathname")).trim()
      : undefined;
    const blobFileName = form.has("fileName") ? String(form.get("fileName")).trim() : undefined;

    const file = form.get("file");
    let fileName: string;
    let fileBuffer: Buffer | undefined;

    if (blobPathname && blobFileName) {
      fileName = blobFileName;
    } else if (file instanceof File && file.size > 0) {
      fileName = file.name;
      fileBuffer = Buffer.from(await file.arrayBuffer());
    } else {
      return NextResponse.json({ error: "Firmware file is required." }, { status: 400 });
    }

    const rawBoard = form.get("boardType");
    const detected = detectFirmwareConfig(fileName, fileBuffer ?? Buffer.alloc(0));
    const boardType = rawBoard ? parseBoardType(rawBoard) : detected.boardType;

    const updated = await addFirmwareVariant(id, {
      label,
      boardType,
      fileName,
      fileBuffer,
      blobPathname,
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

    return NextResponse.json({ firmware: updated }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add firmware file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
