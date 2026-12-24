import fs from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { findDriverById } from "@/lib/drivers";
import { getAppRole } from "@/lib/runtime-config";
import { getDataDir } from "@/lib/storage";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  if (getAppRole() === "flasher") {
    return proxyToAdminBackend(`/api/drivers/${encodeURIComponent(id)}`);
  }

  const driver = findDriverById(id);
  if (!driver) {
    return NextResponse.json({ error: "Unknown driver." }, { status: 404 });
  }

  const driversDir = path.join(getDataDir(), "drivers");
  for (const fileName of driver.localFileNames) {
    const fullPath = path.join(driversDir, fileName);
    try {
      const bytes = await fs.readFile(fullPath);
      return new NextResponse(new Uint8Array(bytes), {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Cache-Control": "no-store",
        },
      });
    } catch {
      // try next candidate filename
    }
  }

  // Fallback to official manufacturer driver page if not yet placed in data/drivers/
  return NextResponse.redirect(driver.officialUrl, { status: 302 });
}
