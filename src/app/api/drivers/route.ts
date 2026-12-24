import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { proxyToAdminBackend } from "@/lib/backend-proxy";
import { getAppRole } from "@/lib/runtime-config";
import { getDataDir } from "@/lib/storage";
import { USB_DRIVERS } from "@/lib/drivers";

async function findLocalDriverFile(candidates: string[]): Promise<string | null> {
  const dir = path.join(getDataDir(), "drivers");
  for (const name of candidates) {
    try {
      await fs.access(path.join(dir, name));
      return name;
    } catch {
      // continue checking candidates
    }
  }
  return null;
}

export async function GET() {
  if (getAppRole() === "flasher") {
    return proxyToAdminBackend("/api/drivers");
  }

  const drivers = await Promise.all(
    USB_DRIVERS.filter((d) => d.requiresInstallOnWindows).map(async (d) => {
      const localFile = await findLocalDriverFile(d.localFileNames);
      return {
        id: d.id,
        vendorId: d.vendorId,
        chipName: d.chipName,
        boardNote: d.boardNote,
        hostedOnServer: Boolean(localFile),
        downloadUrl: `/api/drivers/${d.id}`,
      };
    })
  );

  return NextResponse.json({ drivers }, { headers: { "Cache-Control": "no-store" } });
}
