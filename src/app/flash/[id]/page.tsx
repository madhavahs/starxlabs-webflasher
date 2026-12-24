import type { Metadata } from "next";
import { redirect } from "next/navigation";
import FlasherClient from "@/components/FlasherClient";
import { getAdminBackendUrl, getAppRole, getFlasherBaseUrl } from "@/lib/runtime-config";
import { getFirmwareByIdOrSlug } from "@/lib/storage";
import { PublicFirmwareProfile } from "@/lib/types";

interface SingleFirmwarePageProps {
  params: Promise<{ id: string }>;
}

async function fetchFirmwareMeta(id: string): Promise<PublicFirmwareProfile | null> {
  if (getAppRole() === "flasher") {
    const backendBase = getAdminBackendUrl();
    if (!backendBase) return null;
    try {
      const res = await fetch(`${backendBase}/api/firmwares/${encodeURIComponent(id)}`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      const data = await res.json();
      return (data?.firmware as PublicFirmwareProfile) ?? null;
    } catch {
      return null;
    }
  }

  const fw = await getFirmwareByIdOrSlug(decodeURIComponent(id));
  if (!fw || !fw.enabled) return null;
  return {
    id: fw.id,
    slug: fw.slug || fw.id,
    name: fw.name,
    version: fw.version,
    description: fw.description,
    boardType: fw.boardType,
    fileFormat: fw.fileFormat,
    fileSize: fw.fileSize,
    updatedAt: fw.updatedAt,
  };
}

export async function generateMetadata({ params }: SingleFirmwarePageProps): Promise<Metadata> {
  const { id } = await params;
  const fw = await fetchFirmwareMeta(id);
  if (!fw) {
    return { title: "Firmware Unavailable" };
  }
  return {
    title: `${fw.name} — StarxLabs WebFlasher`,
    description: fw.description || `Upload ${fw.name} firmware via USB`,
  };
}

export default async function SingleFirmwarePage({ params }: SingleFirmwarePageProps) {
  const { id } = await params;
  if (getAppRole() === "admin") {
    const flasherBase = getFlasherBaseUrl();
    if (flasherBase) {
      redirect(`${flasherBase}/flash/${encodeURIComponent(id)}`);
    }
  }
  return <FlasherClient lockedFirmwareId={id} />;
}
