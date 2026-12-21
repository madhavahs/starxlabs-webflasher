import { NextResponse } from "next/server";
import { listFirmwares, toPublicProfile } from "@/lib/storage";

export async function GET() {
  const firmwares = (await listFirmwares())
    .filter((fw) => fw.enabled)
    .map(toPublicProfile);

  return NextResponse.json(
    { firmwares },
    { headers: { "Cache-Control": "no-store" } }
  );
}
