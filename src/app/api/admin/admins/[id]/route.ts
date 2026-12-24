import { NextRequest, NextResponse } from "next/server";
import {
  deleteAdmin,
  findAdminById,
  toPublicAdmin,
  updateAdminPassword,
} from "@/lib/admins";
import { getAdminSession } from "@/lib/auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

async function requireActiveAdmin(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return null;
  const admin = await findAdminById(session.uid);
  return admin ? session : null;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  const session = await requireActiveAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const body = await req.json();
    const password = typeof body?.password === "string" ? body.password : "";
    const updated = await updateAdminPassword(id, password);
    if (!updated) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }
    return NextResponse.json({ admin: toPublicAdmin(updated) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const session = await requireActiveAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const deleted = await deleteAdmin(id, session.uid);
    if (!deleted) {
      return NextResponse.json({ error: "Admin not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
