export type AppRole = "admin" | "flasher";

export function getAppRole(): AppRole {
  return process.env.APP_ROLE === "flasher" ? "flasher" : "admin";
}

export function getFlasherBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_FLASHER_BASE_URL || "").trim().replace(/\/+$/, "");
}

export function getAdminBackendUrl(): string {
  return (process.env.ADMIN_BACKEND_URL || "").trim().replace(/\/+$/, "");
}
