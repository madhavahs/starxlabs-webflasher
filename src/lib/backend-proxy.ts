import { NextResponse } from "next/server";
import { getAdminBackendUrl } from "./runtime-config";

const PASSTHROUGH_HEADERS = [
  "content-type",
  "content-length",
  "content-disposition",
  "cache-control",
  "x-content-type-options",
  "x-firmware-id",
  "x-board-type",
  "x-file-format",
  "x-esp-config",
  "x-uno-config",
  "location",
];

/**
 * Proxy a public GET request from the separate user flasher host to the main
 * admin portal backend (`ADMIN_BACKEND_URL`), streaming binary payloads directly.
 */
export async function proxyToAdminBackend(
  apiPath: string,
  search = ""
): Promise<NextResponse> {
  const backendBase = getAdminBackendUrl();
  if (!backendBase) {
    return NextResponse.json(
      { error: "ADMIN_BACKEND_URL is not configured on this flasher host." },
      { status: 500 }
    );
  }

  const targetUrl = `${backendBase}${apiPath}${search}`;
  try {
    const upstream = await fetch(targetUrl, {
      method: "GET",
      cache: "no-store",
      redirect: "manual",
    });

    const headers = new Headers();
    for (const key of PASSTHROUGH_HEADERS) {
      const value = upstream.headers.get(key);
      if (value) headers.set(key, value);
    }

    if (upstream.status >= 300 && upstream.status < 400 && headers.has("location")) {
      return new NextResponse(null, { status: upstream.status, headers });
    }

    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers,
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to reach the firmware backend server." },
      { status: 502 }
    );
  }
}
