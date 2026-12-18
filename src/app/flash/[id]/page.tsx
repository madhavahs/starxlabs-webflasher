import type { Metadata } from "next";
import FlasherClient from "@/components/FlasherClient";
import { getFirmwareByIdOrSlug } from "@/lib/storage";

interface SingleFirmwarePageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: SingleFirmwarePageProps): Promise<Metadata> {
  const { id } = await params;
  const fw = await getFirmwareByIdOrSlug(decodeURIComponent(id));
  if (!fw || !fw.enabled) {
    return { title: "Firmware Unavailable" };
  }
  return {
    title: `${fw.name} — StarxLabs WebFlasher`,
    description: fw.description || `Upload ${fw.name} firmware via USB`,
  };
}

export default async function SingleFirmwarePage({ params }: SingleFirmwarePageProps) {
  const { id } = await params;
  return <FlasherClient lockedFirmwareId={id} />;
}
