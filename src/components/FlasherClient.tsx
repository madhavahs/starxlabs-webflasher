"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  HelpCircle,
  Info,
  Layers,
  Loader2,
  ShieldCheck,
  Upload,
  Usb,
  X,
} from "lucide-react";
import { flashFirmwareFromServer } from "@/lib/flashers";
import { FlashProgress, WebSerialPort } from "@/lib/flashers/types";
import { findDriverByVendorId, USB_DRIVERS, UsbDriverInfo } from "@/lib/drivers";
import { PublicFirmwareProfile, PublicFirmwareVariant } from "@/lib/types";

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
  usb?: {
    requestDevice(options: { filters: Array<{ vendorId: number }> }): Promise<{
      vendorId: number;
      productName?: string;
    }>;
  };
}

interface FlasherClientProps {
  /** When set, locks the page to this single firmware and hides all others + admin link. */
  lockedFirmwareId?: string;
}

export default function FlasherClient({ lockedFirmwareId }: FlasherClientProps) {
  const isLockedMode = Boolean(lockedFirmwareId);

  const [serialSupported, setSerialSupported] = useState<boolean>(true);
  const [firmwares, setFirmwares] = useState<PublicFirmwareProfile[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string>(lockedFirmwareId ?? "");
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [showVariantModal, setShowVariantModal] = useState<boolean>(false);
  const [completedVariantIds, setCompletedVariantIds] = useState<Record<string, boolean>>({});
  const [port, setPort] = useState<WebSerialPort | null>(null);
  const [portLabel, setPortLabel] = useState<string>("");
  const [flashing, setFlashing] = useState<boolean>(false);
  const [progress, setProgress] = useState<FlashProgress | null>(null);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [showDriverHelp, setShowDriverHelp] = useState<boolean>(false);
  const [detectedDriver, setDetectedDriver] = useState<UsbDriverInfo | null>(null);
  const [driverDetectNote, setDriverDetectNote] = useState<string>("");

  useEffect(() => {
    const nav = navigator as NavigatorWithSerial;
    setSerialSupported(typeof window !== "undefined" && Boolean(nav.serial));

    if (lockedFirmwareId) {
      fetch(`/api/firmwares/${encodeURIComponent(lockedFirmwareId)}`, { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) {
            setNotFound(true);
            return;
          }
          const data = await res.json();
          if (data.firmware) {
            const fw = data.firmware as PublicFirmwareProfile;
            setFirmwares([fw]);
            setSelectedId(fw.id);
            if (fw.variants && fw.variants.length > 1) {
              setSelectedVariantId(null);
              setShowVariantModal(true);
            } else {
              setSelectedVariantId(fw.variants?.[0]?.id ?? null);
              setShowVariantModal(false);
            }
          } else {
            setNotFound(true);
          }
        })
        .catch(() => {
          setErrorMsg("Unable to load firmware details. Please refresh the page.");
        })
        .finally(() => setLoadingList(false));
      return;
    }

    fetch("/api/firmwares", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        const list: PublicFirmwareProfile[] = Array.isArray(data.firmwares) ? data.firmwares : [];
        setFirmwares(list);
        if (list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch(() => {
        setErrorMsg("Unable to load available devices. Please refresh the page.");
      })
      .finally(() => setLoadingList(false));
  }, [lockedFirmwareId]);

  const selectedFirmware = firmwares.find((f) => f.id === selectedId) ?? null;
  const variants: PublicFirmwareVariant[] =
    selectedFirmware?.variants && selectedFirmware.variants.length > 1
      ? selectedFirmware.variants
      : [];
  const hasMultipleVariants = variants.length > 1;
  const selectedVariant = hasMultipleVariants
    ? variants.find((v) => v.id === selectedVariantId) ?? null
    : null;
  const activeBoardType = selectedVariant?.boardType ?? selectedFirmware?.boardType;

  async function handleConnectPort() {
    setErrorMsg("");
    setProgress(null);
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      setSerialSupported(false);
      return;
    }

    try {
      const chosen = await nav.serial.requestPort();
      const info = chosen.getInfo();
      const vid = info.usbVendorId ? `0x${info.usbVendorId.toString(16).padStart(4, "0")}` : null;
      const pid = info.usbProductId ? `0x${info.usbProductId.toString(16).padStart(4, "0")}` : null;
      const chip = info.usbVendorId ? findDriverByVendorId(info.usbVendorId) : null;
      setPort(chosen);
      setPortLabel(
        chip
          ? `${chip.chipName}${vid && pid ? ` (${vid}:${pid})` : ""}`
          : vid && pid
          ? `USB Serial (${vid}:${pid})`
          : "USB Serial Port Connected"
      );
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "NotFoundError") {
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : "Failed to select serial port.");
    }
  }

  function handleDisconnectPort() {
    setPort(null);
    setPortLabel("");
    setProgress(null);
    setErrorMsg("");
  }

  async function handleDetectDriver() {
    setShowDriverHelp(true);
    setDetectedDriver(null);
    setDriverDetectNote("");

    const nav = navigator as NavigatorWithSerial;
    if (!nav.usb) {
      setDriverDetectNote("Pick your board's USB driver below to install:");
      return;
    }

    try {
      const device = await nav.usb.requestDevice({
        filters: USB_DRIVERS.map((d) => ({ vendorId: d.vendorId })),
      });
      const match = findDriverByVendorId(device.vendorId);
      if (match) {
        setDetectedDriver(match);
      } else {
        setDriverDetectNote("Unknown USB chip. Try downloading CH340 or CP210x below.");
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "NotFoundError") {
        setDriverDetectNote("No USB device selected. Pick your driver below if needed:");
        return;
      }
      setDriverDetectNote("Could not auto-detect USB chip. Pick your driver below:");
    }
  }

  async function handleFlash() {
    if (!selectedFirmware || !port || flashing) return;
    if (hasMultipleVariants && !selectedVariant) {
      setShowVariantModal(true);
      return;
    }
    setErrorMsg("");
    setFlashing(true);
    setProgress({ stage: "preparing", percent: 0, message: "Starting upload..." });

    try {
      await flashFirmwareFromServer(
        selectedFirmware.id,
        port,
        (p) => {
          setProgress(p);
        },
        selectedVariant?.id
      );
      if (selectedVariant) {
        setCompletedVariantIds((prev) => ({ ...prev, [selectedVariant.id]: true }));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Firmware upload failed.";
      setErrorMsg(msg);
      setProgress({ stage: "error", percent: 0, message: "Upload failed" });
    } finally {
      setFlashing(false);
    }
  }

  const stepPortNum = isLockedMode ? 1 : 2;
  const stepFlashNum = isLockedMode ? 2 : 3;

  return (
    <div className="flex min-h-screen w-full flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/30 via-zinc-950 to-zinc-950 px-4 py-5 sm:px-8 sm:py-8">
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col">
        {/* Header */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-5 sm:mb-8">
          <div className="flex items-center gap-3.5">
            <img
              src="/logo.jpeg"
              alt="StarxLabs"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-sky-500/40 sm:h-14 sm:w-14"
            />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-400">
                StarxLabs WebFlasher
              </p>
              <h1 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
                {selectedFirmware ? selectedFirmware.name : "StarxLabs WebFlasher"}
              </h1>
              <p className="text-xs text-zinc-400 sm:text-sm">
                {selectedFirmware?.description || "Connect your board via USB and upload firmware"}
              </p>
            </div>
          </div>
          {selectedFirmware && (
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
                activeBoardType === "esp32"
                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                  : "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
              }`}
            >
              {activeBoardType === "esp32" ? "ESP32" : "Arduino Uno"} • v{selectedFirmware.version}
            </span>
          )}
        </header>

        {/* Browser Compatibility Warning */}
        {!serialSupported && (
          <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <div>
              <p className="font-medium">Browser not supported for USB flashing</p>
              <p className="mt-1 text-amber-200/80">
                Please open this page in <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or{" "}
                <strong>Opera</strong> on desktop (over HTTPS or localhost).
              </p>
            </div>
          </div>
        )}

        {/* Main Card */}
        <main className="flex-1 space-y-6 rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-4 shadow-2xl backdrop-blur sm:p-7 lg:p-8">
          {loadingList ? (
            <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 text-sm text-zinc-400">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading firmware...
            </div>
          ) : notFound ? (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-center text-sm text-rose-200">
              This firmware link is unavailable or has been disabled by the administrator.
            </div>
          ) : (
            <>
              {/* Firmware Header (Locked) or Selector (Public Catalog) */}
              {isLockedMode && selectedFirmware ? (
                <section className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-semibold text-white">
                        {selectedFirmware.name}
                      </span>
                      <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                        v{selectedFirmware.version}
                      </span>
                    </div>
                    {selectedFirmware.description && (
                      <p className="mt-1 text-sm text-zinc-300">{selectedFirmware.description}</p>
                    )}
                    {hasMultipleVariants && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        {selectedVariant ? (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900/90 px-2.5 py-1 text-xs font-medium text-indigo-200 ring-1 ring-indigo-500/30">
                            <Layers className="h-3.5 w-3.5 text-indigo-400" />
                            Selected: {selectedVariant.label}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30">
                            No code selected yet
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={flashing}
                          onClick={() => setShowVariantModal(true)}
                          className="rounded-lg border border-indigo-500/40 bg-indigo-600/20 px-2.5 py-1 text-xs font-medium text-indigo-200 hover:bg-indigo-600/30 disabled:opacity-50"
                        >
                          {selectedVariant ? "Switch Code" : "Select Code"}
                        </button>
                      </div>
                    )}
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                      activeBoardType === "esp32"
                        ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                        : "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                    }`}
                  >
                    {activeBoardType === "esp32" ? "ESP32" : "Arduino Uno"}
                  </span>
                </section>
              ) : (
                <section>
                  <div className="mb-3 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                      1
                    </span>
                    <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
                      Select Firmware
                    </h2>
                  </div>

                  {firmwares.length === 0 ? (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-5 text-center text-sm text-zinc-400">
                      No firmwares are currently published. Please contact your administrator.
                    </div>
                  ) : (
                    <div className="grid gap-3">
                      {firmwares.map((fw) => {
                        const active = fw.id === selectedId;
                        return (
                          <button
                            key={fw.id}
                            type="button"
                            disabled={flashing}
                            onClick={() => {
                              setSelectedId(fw.id);
                              setProgress(null);
                              setErrorMsg("");
                            }}
                            className={`flex w-full items-start justify-between rounded-xl border p-4 text-left transition ${
                              active
                                ? "border-indigo-500/70 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                                : "border-zinc-800 bg-zinc-950/50 hover:border-zinc-700"
                            } disabled:opacity-60`}
                          >
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-white">{fw.name}</span>
                                <span className="rounded-md bg-zinc-800 px-2 py-0.5 text-xs text-zinc-300">
                                  v{fw.version}
                                </span>
                              </div>
                              {fw.description && (
                                <p className="mt-1 text-sm text-zinc-400">{fw.description}</p>
                              )}
                            </div>
                            <span
                              className={`ml-3 shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                                fw.boardType === "esp32"
                                  ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30"
                                  : "bg-sky-500/15 text-sky-300 ring-1 ring-sky-500/30"
                              }`}
                            >
                              {fw.boardType === "esp32" ? "ESP32" : "Arduino Uno"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {!isLockedMode && <hr className="border-zinc-800/80" />}

              {/* Connect USB Port */}
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                    {stepPortNum}
                  </span>
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
                    Connect Device Port
                  </h2>
                </div>

                {!port ? (
                  <button
                    type="button"
                    disabled={!serialSupported || flashing || !selectedFirmware}
                    onClick={handleConnectPort}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Usb className="h-4 w-4 text-indigo-400" />
                    Connect USB Port
                  </button>
                ) : (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                    <div className="flex items-center gap-2.5 text-sm text-emerald-200">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>{portLabel}</span>
                    </div>
                    <button
                      type="button"
                      disabled={flashing}
                      onClick={handleDisconnectPort}
                      className="text-xs font-medium text-zinc-300 underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
                    >
                      Change Port
                    </button>
                  </div>
                )}

                {!port && (
                  <div className="mt-3 space-y-3">
                    <button
                      type="button"
                      onClick={() => void handleDetectDriver()}
                      className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-indigo-300"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      Port not showing? Detect &amp; Download USB Driver
                    </button>

                    {showDriverHelp && (
                      <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 text-xs">
                        {detectedDriver ? (
                          detectedDriver.requiresInstallOnWindows ? (
                            <div className="space-y-2">
                              <p className="font-medium text-emerald-300">
                                Detected: {detectedDriver.chipName}
                              </p>
                              <p className="text-zinc-400">
                                Install this driver, then unplug and replug your USB cable and click{" "}
                                <strong className="text-zinc-200">Connect USB Port</strong>.
                              </p>
                              <a
                                href={`/api/drivers/${detectedDriver.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-500"
                              >
                                <Download className="h-3.5 w-3.5" />
                                Download {detectedDriver.id.toUpperCase()} Driver
                              </a>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <p className="font-medium text-emerald-300">
                                Detected: {detectedDriver.chipName}
                              </p>
                              <p className="text-zinc-400">
                                This board uses your system&apos;s built-in USB driver (no install needed).
                                Try a data-capable USB cable or hold BOOT while plugging in.
                              </p>
                            </div>
                          )
                        ) : (
                          <p className="text-zinc-400">
                            {driverDetectNote || "Select your board's USB-to-Serial driver:"}
                          </p>
                        )}

                        <div className="grid gap-1.5 border-t border-zinc-800/80 pt-2.5">
                          {USB_DRIVERS.filter((d) => d.requiresInstallOnWindows).map((d) => (
                            <a
                              key={d.id}
                              href={`/api/drivers/${d.id}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-zinc-300 hover:border-zinc-700 hover:text-white"
                            >
                              <span>
                                <strong className="text-white">{d.id.toUpperCase()}</strong>{" "}
                                <span className="text-zinc-400">— {d.boardNote}</span>
                              </span>
                              <Download className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Always-visible Instructions */}
                <div className="mt-3 rounded-xl border border-zinc-800/90 bg-zinc-950/60 p-3.5 text-xs text-zinc-400">
                  <div className="mb-1.5 flex items-center gap-1.5 font-medium text-zinc-300">
                    <Info className="h-3.5 w-3.5 text-indigo-400" />
                    Connection &amp; Upload Instructions
                  </div>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>
                      Use a <strong>data-capable USB cable</strong> (some cables only charge) and{" "}
                      <strong>Chrome / Edge / Opera</strong> on desktop.
                    </li>
                    <li>
                      Close any other software using the port (Arduino IDE, Serial Monitor, PlatformIO).
                    </li>
                    {activeBoardType === "esp32" && (
                      <>
                        <li>
                          If ESP32 fails to connect, hold the <strong>BOOT</strong> button while clicking{" "}
                          <strong>Flash Firmware</strong>.
                        </li>
                        <li>
                          If it fails again, <strong>plug out the ESP32 USB cable and reconnect it</strong>, then click{" "}
                          <strong>Change Port</strong> to disconnect and reconnect the port.
                        </li>
                        <li>
                          After uploading finishes, press the <strong>Enable (EN / RST)</strong> button on your ESP32 to start the firmware.
                        </li>
                      </>
                    )}
                  </ul>
                </div>
              </section>

              <hr className="border-zinc-800/80" />

              {/* Flash Firmware */}
              <section>
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                    {stepFlashNum}
                  </span>
                  <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-300">
                    Upload Firmware
                  </h2>
                </div>

                <button
                  type="button"
                  disabled={
                    !serialSupported ||
                    !selectedFirmware ||
                    !port ||
                    flashing ||
                    (hasMultipleVariants && !selectedVariant)
                  }
                  onClick={handleFlash}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {flashing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Flashing in progress...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      {selectedVariant
                        ? `Flash "${selectedVariant.label}"`
                        : "Flash Firmware"}
                    </>
                  )}
                </button>

                {progress && progress.stage !== "error" && (
                  <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                    <div className="mb-2 flex items-center justify-between text-sm">
                      <span
                        className={
                          progress.stage === "done"
                            ? "flex items-center gap-1.5 font-medium text-emerald-400"
                            : "text-zinc-300"
                        }
                      >
                        {progress.stage === "done" && <CheckCircle2 className="h-4 w-4" />}
                        {progress.message}
                      </span>
                      <span className="font-mono text-xs text-zinc-400">{progress.percent}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className={`h-full transition-all duration-200 ${
                          progress.stage === "done" ? "bg-emerald-500" : "bg-indigo-500"
                        }`}
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                    {progress.stage === "done" && activeBoardType === "esp32" && (
                      <p className="mt-2.5 text-xs font-medium text-emerald-300">
                        Next step: Press the <strong>Enable (EN / RST)</strong> button on your ESP32 board to run the uploaded firmware.
                      </p>
                    )}
                    {progress.stage === "done" && hasMultipleVariants && (
                      <div className="mt-3 pt-2 border-t border-zinc-800/80">
                        <button
                          type="button"
                          onClick={() => setShowVariantModal(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Select Another Code &amp; Upload
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <div className="space-y-1.5">
                      <p className="font-medium">Upload could not be completed</p>
                      <p className="text-rose-200/80">{errorMsg}</p>
                      <p className="text-xs text-rose-100/90">
                        <strong>How to fix:</strong> Plug out your {activeBoardType === "esp32" ? "ESP32" : "board"} USB cable and reconnect it, click{" "}
                        <strong>Change Port</strong> to disconnect and reconnect the port, and try again
                        {activeBoardType === "esp32"
                          ? " (hold BOOT while clicking Flash if needed)."
                          : "."}
                      </p>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </main>

        <footer className="mt-8 flex items-center justify-center gap-2 border-t border-zinc-800/60 pt-5 text-xs text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
          <span>StarxLabs WebFlasher • Direct USB browser flashing</span>
        </footer>
      </div>

      {/* Multi-File Firmware Selection Popup */}
      {showVariantModal && hasMultipleVariants && selectedFirmware && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                  {selectedFirmware.name}
                </p>
                <h2 className="mt-0.5 text-lg font-semibold text-white">
                  Choose Firmware Code to Upload
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Select a file below, upload it to your board, then switch to the next file if
                  needed.
                </p>
              </div>
              {selectedVariant && (
                <button
                  type="button"
                  onClick={() => setShowVariantModal(false)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {variants.map((v, idx) => {
                const isSelected = selectedVariant?.id === v.id;
                const isDone = Boolean(completedVariantIds[v.id]);
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      setSelectedVariantId(v.id);
                      setShowVariantModal(false);
                      setProgress(null);
                      setErrorMsg("");
                    }}
                    className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40"
                        : "border-zinc-800 bg-zinc-950/70 hover:border-indigo-500/60 hover:bg-zinc-950"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-300">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-white">{v.label}</span>
                          {isDone && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              Uploaded
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-zinc-400">
                          {v.boardType === "esp32" ? "ESP32" : "Arduino Uno"} • .{v.fileFormat}
                        </p>
                      </div>
                    </div>
                    <Upload className="h-4 w-4 shrink-0 text-indigo-400" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
