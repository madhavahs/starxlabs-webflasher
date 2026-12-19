import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { isAdminRequest } from "@/lib/auth";
import { BLOB_UPLOADS_PREFIX, getStorageMode } from "@/lib/storage";

export async function POST(req: NextRequest): Promise<NextResponse> {
  if (getStorageMode() !== "vercel-blob") {
    return NextResponse.json(
      { error: "Vercel Blob storage is not configured." },
      { status: 400 }
    );
  }

  const body = (await req.json()) as HandleUploadBody;
  if (body.type === "blob.generate-client-token" && !isAdminRequest(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const jsonResponse = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(BLOB_UPLOADS_PREFIX)) {
          throw new Error("Invalid upload pathname.");
        }
        return {
          maximumSizeInBytes: 16 * 1024 * 1024,
          addRandomSuffix: false,
          allowOverwrite: true,
        };
      },
      onUploadCompleted: async () => {
        // Metadata is persisted by /api/admin/firmwares once upload completes
      },
    });

    return NextResponse.json(jsonResponse);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Blob upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
