import { NextRequest, NextResponse } from "next/server";
import { findAdminById } from "@/lib/admins";
import { getAdminSession } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const session = getAdminSession(req);
  if (!session) {
    return NextResponse.json({ authenticated: false });
  }

  const admin = await findAdminById(session.uid);
  if (!admin) {
    return NextResponse.json({ authenticated: false });
  }

  return NextResponse.json({
    authenticated: true,
    user: { id: admin.id, username: admin.username },
  });
}
