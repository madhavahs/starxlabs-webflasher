import { NextRequest, NextResponse } from "next/server";
import { createAdmin, findAdminById, listAdmins, toPublicAdmin } from "@/lib/admins";
import { getAdminSession } from "@/lib/auth";

async function requireActiveAdmin(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) return null;
  const admin = await findAdminById(session.uid);
  return admin ? session : null;
}

export async function GET(req: NextRequest) {
  const session = await requireActiveAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admins = (await listAdmins()).map(toPublicAdmin);
  return NextResponse.json({ admins }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const session = await requireActiveAdmin(req);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const username = typeof body?.username === "string" ? body.username : "";
    const password = typeof body?.password === "string" ? body.password : "";

    const created = await createAdmin(username, password);
    return NextResponse.json({ admin: toPublicAdmin(created) }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create admin.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
