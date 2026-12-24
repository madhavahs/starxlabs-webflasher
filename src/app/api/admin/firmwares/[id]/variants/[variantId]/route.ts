import { NextRequest, NextResponse } from "next/server";
import { isAdminRequest } from "@/lib/auth";
import { deleteFirmwareVariant, renameFirmwareVariant } from "@/lib/storage";

interface RouteContext {
  params: Promise<{ id: string; variantId: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, variantId } = await context.params;
  try {
    const body = await req.json();
    const label = typeof body?.label === "string" ? body.label : "";
    const updated = await renameFirmwareVariant(id, variantId, label);
    if (!updated) {
      return NextResponse.json({ error: "Firmware file not found." }, { status: 404 });
    }
    return NextResponse.json({ firmware: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to rename firmware file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  if (!isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id, variantId } = await context.params;
  try {
    const updated = await deleteFirmwareVariant(id, variantId);
    if (!updated) {
      return NextResponse.json({ error: "Firmware file not found." }, { status: 404 });
    }
    return NextResponse.json({ firmware: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to remove firmware file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
