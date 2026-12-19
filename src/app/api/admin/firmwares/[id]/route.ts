import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { deleteFirmware, getFirmwareById, updateFirmware } from "@/lib/storage";
import { parseBoardType, parseEspConfigFromForm, parseUnoConfigFromForm } from "@/lib/form-parse";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await getFirmwareById(id);
  if (!existing) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const body = await req.json();
      const updated = await updateFirmware(id, {
        enabled: typeof body.enabled === "boolean" ? body.enabled : undefined,
        name: typeof body.name === "string" ? body.name : undefined,
        version: typeof body.version === "string" ? body.version : undefined,
        description: typeof body.description === "string" ? body.description : undefined,
      });
      return NextResponse.json({ firmware: updated });
    }

    const form = await req.formData();
    const boardType = form.get("boardType")
      ? parseBoardType(form.get("boardType"))
      : existing.boardType;

    const blobPathname = form.has("blobPathname")
      ? String(form.get("blobPathname")).trim()
      : undefined;
    const blobFileName = form.has("fileName") ? String(form.get("fileName")).trim() : undefined;

    const file = form.get("file");
    let fileName: string | undefined;
    let fileBuffer: Buffer | undefined;
    if (blobPathname && blobFileName) {
      fileName = blobFileName;
    } else if (file instanceof File && file.size > 0) {
      fileName = file.name;
      fileBuffer = Buffer.from(await file.arrayBuffer());
    }

    const updated = await updateFirmware(id, {
      name: form.has("name") ? String(form.get("name")) : undefined,
      slug: form.has("slug") ? String(form.get("slug")) : undefined,
      version: form.has("version") ? String(form.get("version")) : undefined,
      description: form.has("description") ? String(form.get("description")) : undefined,
      boardType,
      enabled: form.has("enabled") ? form.get("enabled") !== "false" : undefined,
      fileName,
      fileBuffer,
      blobPathname,
      espConfig: boardType === "esp32" ? parseEspConfigFromForm(form) : undefined,
      unoConfig: boardType === "arduino-uno" ? parseUnoConfigFromForm(form) : undefined,
    });

    return NextResponse.json({ firmware: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update firmware.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const deleted = await deleteFirmware(id);
  if (!deleted) {
    return NextResponse.json({ error: "Firmware not found." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
