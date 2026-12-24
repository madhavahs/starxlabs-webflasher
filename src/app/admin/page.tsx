"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Cpu,
  Edit2,
  ExternalLink,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Plus,
  Settings,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  BoardType,
  DEFAULT_ESP_CONFIG,
  DEFAULT_UNO_CONFIG,
  FirmwareProfile,
  FlashFreq,
  FlashMode,
  FlashSize,
  PublicAdminUser,
} from "@/lib/types";
import { upload } from "@vercel/blob/client";
import { detectFirmwareConfig } from "@/lib/firmware-detect";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: string; username: string } | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<"firmwares" | "settings">("firmwares");
  const [admins, setAdmins] = useState<PublicAdminUser[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminConfirm, setNewAdminConfirm] = useState("");
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminMsg, setAdminMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pwModalAdmin, setPwModalAdmin] = useState<PublicAdminUser | null>(null);
  const [pwModalValue, setPwModalValue] = useState("");
  const [pwModalConfirm, setPwModalConfirm] = useState("");
  const [pwModalSaving, setPwModalSaving] = useState(false);
  const [pwModalError, setPwModalError] = useState("");

  // Multi-file variant modal state
  const [variantsModalFw, setVariantsModalFw] = useState<FirmwareProfile | null>(null);
  const [variantLabel, setVariantLabel] = useState("");
  const [variantBoardType, setVariantBoardType] = useState<BoardType>("esp32");
  const [variantFile, setVariantFile] = useState<File | null>(null);
  const [variantDetectedSummary, setVariantDetectedSummary] = useState("");
  const [variantEspConfig, setVariantEspConfig] = useState(DEFAULT_ESP_CONFIG);
  const [variantUnoConfig, setVariantUnoConfig] = useState(DEFAULT_UNO_CONFIG);
  const [variantSaving, setVariantSaving] = useState(false);
  const [variantError, setVariantError] = useState("");

  const [firmwares, setFirmwares] = useState<FirmwareProfile[]>([]);
  const [storageMode, setStorageMode] = useState<string>("filesystem");
  const [blobAccess, setBlobAccess] = useState<"private" | "public">("private");
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FirmwareProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [createdShareId, setCreatedShareId] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [version, setVersion] = useState("1.0.0");
  const [description, setDescription] = useState("");
  const [boardType, setBoardType] = useState<BoardType>("esp32");
  const [enabled, setEnabled] = useState(true);
  const [file, setFile] = useState<File | null>(null);

  // ESP32 config
  const [espBaudRate, setEspBaudRate] = useState(DEFAULT_ESP_CONFIG.baudRate);
  const [espFlashOffset, setEspFlashOffset] = useState(DEFAULT_ESP_CONFIG.flashOffset);
  const [espFlashMode, setEspFlashMode] = useState<FlashMode>(DEFAULT_ESP_CONFIG.flashMode);
  const [espFlashFreq, setEspFlashFreq] = useState<FlashFreq>(DEFAULT_ESP_CONFIG.flashFreq);
  const [espFlashSize, setEspFlashSize] = useState<FlashSize>(DEFAULT_ESP_CONFIG.flashSize);
  const [espEraseAll, setEspEraseAll] = useState(DEFAULT_ESP_CONFIG.eraseAll);

  // Uno config
  const [unoBaudRate, setUnoBaudRate] = useState(DEFAULT_UNO_CONFIG.baudRate);
  const [unoVerifyAfterFlash, setUnoVerifyAfterFlash] = useState(
    DEFAULT_UNO_CONFIG.verifyAfterFlash
  );
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [detectedSummary, setDetectedSummary] = useState("");

  async function loadFirmwares() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/firmwares", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      setFirmwares(Array.isArray(data.firmwares) ? data.firmwares : []);
      if (data.storageMode) setStorageMode(data.storageMode);
      if (data.blobAccess === "public" || data.blobAccess === "private") {
        setBlobAccess(data.blobAccess);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadAdmins() {
    setLoadingAdmins(true);
    try {
      const res = await fetch("/api/admin/admins", { cache: "no-store" });
      if (res.status === 401) {
        setAuthenticated(false);
        setCurrentUser(null);
        return;
      }
      const data = await res.json();
      setAdmins(Array.isArray(data.admins) ? data.admins : []);
    } finally {
      setLoadingAdmins(false);
    }
  }

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        const isAuth = Boolean(data.authenticated);
        setAuthenticated(isAuth);
        if (isAuth) {
          setCurrentUser(data.user ?? null);
          void loadFirmwares();
          void loadAdmins();
        }
      })
      .finally(() => setAuthChecked(true));
  }, []);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError("");
    setLoggingIn(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setAuthError(err.error || "Invalid username or password.");
        return;
      }
      const data = await res.json().catch(() => ({}));
      setAuthenticated(true);
      setCurrentUser(data.user ?? null);
      setPassword("");
      await Promise.all([loadFirmwares(), loadAdmins()]);
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setCurrentUser(null);
    setFirmwares([]);
    setAdmins([]);
    setActiveTab("firmwares");
  }

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setAdminMsg(null);
    if (newAdminPassword !== newAdminConfirm) {
      setAdminMsg({ type: "err", text: "Passwords do not match." });
      return;
    }
    setCreatingAdmin(true);
    try {
      const res = await fetch("/api/admin/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newAdminUsername,
          password: newAdminPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAdminMsg({ type: "err", text: data.error || "Failed to add admin." });
        return;
      }
      setNewAdminUsername("");
      setNewAdminPassword("");
      setNewAdminConfirm("");
      setAdminMsg({ type: "ok", text: `Admin "${data.admin?.username}" added successfully.` });
      await loadAdmins();
    } finally {
      setCreatingAdmin(false);
    }
  }

  async function handleUpdateAdminPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwModalAdmin) return;
    setPwModalError("");
    if (pwModalValue !== pwModalConfirm) {
      setPwModalError("Passwords do not match.");
      return;
    }
    setPwModalSaving(true);
    try {
      const res = await fetch(`/api/admin/admins/${pwModalAdmin.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: pwModalValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwModalError(data.error || "Failed to update password.");
        return;
      }
      setPwModalAdmin(null);
      setPwModalValue("");
      setPwModalConfirm("");
      setAdminMsg({ type: "ok", text: `Password updated for "${pwModalAdmin.username}".` });
    } finally {
      setPwModalSaving(false);
    }
  }

  async function handleDeleteAdmin(admin: PublicAdminUser) {
    setAdminMsg(null);
    if (!confirm(`Remove admin "${admin.username}"? Their active sessions will be revoked.`)) {
      return;
    }
    const res = await fetch(`/api/admin/admins/${admin.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setAdminMsg({ type: "err", text: data.error || "Failed to remove admin." });
      return;
    }
    setAdminMsg({ type: "ok", text: `Admin "${admin.username}" removed.` });
    await loadAdmins();
  }

  function openVariantsModal(fw: FirmwareProfile) {
    setVariantsModalFw(fw);
    setVariantLabel("");
    setVariantBoardType(fw.boardType);
    setVariantFile(null);
    setVariantDetectedSummary("");
    setVariantEspConfig(DEFAULT_ESP_CONFIG);
    setVariantUnoConfig(DEFAULT_UNO_CONFIG);
    setVariantError("");
  }

  async function handleVariantFileSelect(chosen: File | null) {
    setVariantFile(chosen);
    setVariantDetectedSummary("");
    if (!chosen) return;

    const headerSlice = await chosen.slice(0, Math.min(chosen.size, 0x1020)).arrayBuffer();
    const bytes = new Uint8Array(headerSlice);
    const probeBytes =
      chosen.size > bytes.length
        ? (() => {
            const full = new Uint8Array(chosen.size);
            full.set(bytes, 0);
            return full;
          })()
        : bytes;

    const detected = detectFirmwareConfig(chosen.name, probeBytes);
    setVariantBoardType(detected.boardType);
    setVariantDetectedSummary(detected.summary);
    if (!variantLabel.trim()) {
      setVariantLabel(chosen.name.replace(/\.(bin|hex)$/i, ""));
    }
    if (detected.espConfig) setVariantEspConfig(detected.espConfig);
    if (detected.unoConfig) setVariantUnoConfig(detected.unoConfig);
  }

  async function handleAddVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!variantsModalFw) return;
    setVariantError("");
    if (!variantLabel.trim()) {
      setVariantError("Please enter a display name for this file.");
      return;
    }
    if (!variantFile) {
      setVariantError("Please choose a .bin or .hex file to upload.");
      return;
    }

    setVariantSaving(true);
    try {
      const fd = new FormData();
      fd.append("label", variantLabel.trim());
      fd.append("boardType", variantBoardType);

      if (storageMode === "vercel-blob" && variantFile.size > 4 * 1024 * 1024) {
        const ext = variantFile.name.toLowerCase().endsWith(".hex") ? ".hex" : ".bin";
        const blobId = crypto.randomUUID();
        const pathname = `webflasher/uploads/${blobId}${ext}`;
        const uploaded = await upload(pathname, variantFile, {
          access: blobAccess,
          handleUploadUrl: "/api/admin/blob-upload",
          multipart: variantFile.size > 8 * 1024 * 1024,
        });
        fd.append("blobPathname", uploaded.pathname);
        fd.append("fileName", variantFile.name);
      } else {
        fd.append("file", variantFile);
      }

      if (variantBoardType === "esp32") {
        fd.append("espBaudRate", String(variantEspConfig.baudRate));
        fd.append("espFlashOffset", variantEspConfig.flashOffset);
        fd.append("espFlashMode", variantEspConfig.flashMode);
        fd.append("espFlashFreq", variantEspConfig.flashFreq);
        fd.append("espFlashSize", variantEspConfig.flashSize);
        fd.append("espEraseAll", String(variantEspConfig.eraseAll));
      } else {
        fd.append("unoBaudRate", String(variantUnoConfig.baudRate));
        fd.append("unoVerifyAfterFlash", String(variantUnoConfig.verifyAfterFlash));
      }

      const res = await fetch(`/api/admin/firmwares/${variantsModalFw.id}/variants`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setVariantError(data.error || "Failed to add file.");
        return;
      }
      setVariantsModalFw(data.firmware);
      setVariantLabel("");
      setVariantFile(null);
      setVariantDetectedSummary("");
      await loadFirmwares();
    } catch (err: unknown) {
      setVariantError(err instanceof Error ? err.message : "Failed to add file.");
    } finally {
      setVariantSaving(false);
    }
  }

  async function handleRenameVariant(variantId: string, currentLabel: string) {
    if (!variantsModalFw) return;
    const nextLabel = prompt("Enter a new display name for this file:", currentLabel);
    if (!nextLabel || !nextLabel.trim() || nextLabel.trim() === currentLabel) return;
    setVariantError("");
    const res = await fetch(
      `/api/admin/firmwares/${variantsModalFw.id}/variants/${variantId}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: nextLabel.trim() }),
      }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setVariantError(data.error || "Failed to rename file.");
      return;
    }
    setVariantsModalFw(data.firmware);
    await loadFirmwares();
  }

  async function handleDeleteVariant(variantId: string, label: string) {
    if (!variantsModalFw) return;
    if (!confirm(`Remove file "${label}" from "${variantsModalFw.name}"?`)) return;
    setVariantError("");
    const res = await fetch(
      `/api/admin/firmwares/${variantsModalFw.id}/variants/${variantId}`,
      { method: "DELETE" }
    );
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setVariantError(data.error || "Failed to remove file.");
      return;
    }
    setVariantsModalFw(data.firmware);
    await loadFirmwares();
  }

  function toSlugPreview(raw: string): string {
    return raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function openCreateModal() {
    setEditing(null);
    setName("");
    setSlug("");
    setSlugTouched(false);
    setVersion("1.0.0");
    setDescription("");
    setBoardType("esp32");
    setEnabled(true);
    setFile(null);
    setEspBaudRate(DEFAULT_ESP_CONFIG.baudRate);
    setEspFlashOffset(DEFAULT_ESP_CONFIG.flashOffset);
    setEspFlashMode(DEFAULT_ESP_CONFIG.flashMode);
    setEspFlashFreq(DEFAULT_ESP_CONFIG.flashFreq);
    setEspFlashSize(DEFAULT_ESP_CONFIG.flashSize);
    setEspEraseAll(DEFAULT_ESP_CONFIG.eraseAll);
    setUnoBaudRate(DEFAULT_UNO_CONFIG.baudRate);
    setUnoVerifyAfterFlash(DEFAULT_UNO_CONFIG.verifyAfterFlash);
    setShowAdvanced(false);
    setDetectedSummary("");
    setFormError("");
    setModalOpen(true);
  }

  function openEditModal(fw: FirmwareProfile) {
    setEditing(fw);
    setName(fw.name);
    setSlug(fw.slug || toSlugPreview(fw.name));
    setSlugTouched(true);
    setVersion(fw.version);
    setDescription(fw.description);
    setBoardType(fw.boardType);
    setEnabled(fw.enabled);
    setFile(null);
    setEspBaudRate(fw.espConfig?.baudRate ?? DEFAULT_ESP_CONFIG.baudRate);
    setEspFlashOffset(fw.espConfig?.flashOffset ?? DEFAULT_ESP_CONFIG.flashOffset);
    setEspFlashMode(fw.espConfig?.flashMode ?? DEFAULT_ESP_CONFIG.flashMode);
    setEspFlashFreq(fw.espConfig?.flashFreq ?? DEFAULT_ESP_CONFIG.flashFreq);
    setEspFlashSize(
      (fw.espConfig?.flashSize as string) === "detect"
        ? "keep"
        : fw.espConfig?.flashSize ?? DEFAULT_ESP_CONFIG.flashSize
    );
    setEspEraseAll(fw.espConfig?.eraseAll ?? DEFAULT_ESP_CONFIG.eraseAll);
    setUnoBaudRate(fw.unoConfig?.baudRate ?? DEFAULT_UNO_CONFIG.baudRate);
    setUnoVerifyAfterFlash(fw.unoConfig?.verifyAfterFlash ?? DEFAULT_UNO_CONFIG.verifyAfterFlash);
    setShowAdvanced(false);
    setDetectedSummary("");
    setFormError("");
    setModalOpen(true);
  }

  async function handleFileSelect(chosen: File | null) {
    setFile(chosen);
    setDetectedSummary("");
    if (!chosen) return;

    const headerSlice = await chosen.slice(0, Math.min(chosen.size, 0x1020)).arrayBuffer();
    const bytes = new Uint8Array(headerSlice);
    // Preserve actual file length for Uno <= 32KB heuristic when file > 0x1020
    const probeBytes =
      chosen.size > bytes.length
        ? (() => {
            const full = new Uint8Array(chosen.size);
            full.set(bytes, 0);
            return full;
          })()
        : bytes;

    const detected = detectFirmwareConfig(chosen.name, probeBytes);
    setBoardType(detected.boardType);
    setDetectedSummary(detected.summary);

    if (!name.trim()) {
      const autoName = chosen.name.replace(/\.(bin|hex)$/i, "");
      setName(autoName);
      if (!slugTouched) {
        setSlug(toSlugPreview(autoName));
      }
    }

    if (detected.espConfig) {
      setEspBaudRate(detected.espConfig.baudRate);
      setEspFlashOffset(detected.espConfig.flashOffset);
      setEspFlashMode(detected.espConfig.flashMode);
      setEspFlashFreq(detected.espConfig.flashFreq);
      setEspFlashSize(detected.espConfig.flashSize);
      setEspEraseAll(detected.espConfig.eraseAll);
    }
    if (detected.unoConfig) {
      setUnoBaudRate(detected.unoConfig.baudRate);
      setUnoVerifyAfterFlash(detected.unoConfig.verifyAfterFlash);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    if (!editing && !file) {
      setFormError("Please select a firmware file to upload.");
      return;
    }

    const fd = new FormData();
    fd.append("name", name);
    if (slug.trim()) {
      fd.append("slug", slug.trim());
    }
    fd.append("version", version);
    fd.append("description", description);
    fd.append("boardType", boardType);
    fd.append("enabled", String(enabled));
    setSaving(true);
    try {
      if (file) {
        if (storageMode === "vercel-blob" && file.size > 4 * 1024 * 1024) {
          const ext = file.name.toLowerCase().endsWith(".hex") ? ".hex" : ".bin";
          const blobId = editing?.id || crypto.randomUUID();
          const pathname = `webflasher/uploads/${blobId}${ext}`;
          const uploaded = await upload(pathname, file, {
            access: blobAccess,
            handleUploadUrl: "/api/admin/blob-upload",
            multipart: file.size > 8 * 1024 * 1024,
          });
          fd.append("blobPathname", uploaded.pathname);
          fd.append("fileName", file.name);
        } else {
          fd.append("file", file);
        }
      }

      if (boardType === "esp32") {
        fd.append("espBaudRate", String(espBaudRate));
        fd.append("espFlashOffset", espFlashOffset);
        fd.append("espFlashMode", espFlashMode);
        fd.append("espFlashFreq", espFlashFreq);
        fd.append("espFlashSize", espFlashSize);
        fd.append("espEraseAll", String(espEraseAll));
      } else {
        fd.append("unoBaudRate", String(unoBaudRate));
        fd.append("unoVerifyAfterFlash", String(unoVerifyAfterFlash));
      }

      const url = editing ? `/api/admin/firmwares/${editing.id}` : "/api/admin/firmwares";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, { method, body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error || "Failed to save firmware.");
        return;
      }
      setModalOpen(false);
      if (!editing && data.firmware) {
        setCreatedShareId(data.firmware.slug || data.firmware.id);
      }
      await loadFirmwares();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Failed to save firmware.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleEnabled(fw: FirmwareProfile) {
    await fetch(`/api/admin/firmwares/${fw.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !fw.enabled }),
    });
    await loadFirmwares();
  }

  async function handleDelete(fw: FirmwareProfile) {
    if (!confirm(`Delete "${fw.name}" (v${fw.version})? This cannot be undone.`)) return;
    await fetch(`/api/admin/firmwares/${fw.id}`, { method: "DELETE" });
    if (createdShareId === fw.id) setCreatedShareId(null);
    await loadFirmwares();
  }

  function getShareUrl(id: string): string {
    const base = (process.env.NEXT_PUBLIC_FLASHER_BASE_URL || "").trim().replace(/\/+$/, "");
    if (base) return `${base}/flash/${id}`;
    if (typeof window === "undefined") return `/flash/${id}`;
    return `${window.location.origin}/flash/${id}`;
  }

  async function handleCopyLink(id: string) {
    await navigator.clipboard.writeText(getShareUrl(id));
    setCopiedId(id);
    setTimeout(() => {
      setCopiedId((curr) => (curr === id ? null : curr));
    }, 2000);
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 text-zinc-400">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen w-full flex-col justify-between bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/30 via-zinc-950 to-zinc-950 px-4 py-6 sm:px-8">
        <div className="mx-auto my-auto w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 shadow-2xl backdrop-blur sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <img
              src="/logo.jpeg"
              alt="StarxLabs"
              className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-sky-500/40"
            />
            <div>
              <h1 className="text-lg font-semibold text-white">StarxLabs WebFlasher</h1>
              <p className="text-xs text-zinc-400">Admin Login</p>
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Username
              </label>
              <input
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter admin username"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-300">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-indigo-500"
              />
            </div>

            {authError && <p className="text-xs text-rose-400">{authError}</p>}

            <button
              type="submit"
              disabled={loggingIn}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {loggingIn && <Loader2 className="h-4 w-4 animate-spin" />}
              Sign In
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-zinc-950 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
      <div className="mx-auto w-full max-w-7xl">
        {/* Top Bar */}
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/logo.jpeg"
              alt="StarxLabs"
              className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-sky-500/40"
            />
            <div>
              <h1 className="text-xl font-semibold text-white">StarxLabs WebFlasher — Admin</h1>
              <p className="text-xs text-zinc-400">
                Upload .bin / .hex files and generate external user flasher links
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {currentUser && (
              <span className="rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300">
                Signed in as <strong className="text-white">{currentUser.username}</strong>
              </span>
            )}
            {activeTab === "firmwares" && (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                <Plus className="h-4 w-4" />
                Add Firmware
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        </header>

        {/* Navigation Tabs */}
        <div className="mb-6 flex items-center gap-2 border-b border-zinc-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("firmwares")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              activeTab === "firmwares"
                ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            }`}
          >
            <Cpu className="h-4 w-4" />
            Firmwares
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab("settings");
              void loadAdmins();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-sm font-medium transition ${
              activeTab === "settings"
                ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30"
                : "text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200"
            }`}
          >
            <Settings className="h-4 w-4" />
            Settings &amp; Admins
          </button>
        </div>

        {/* External User Flasher Host Notice */}
        {!(process.env.NEXT_PUBLIC_FLASHER_BASE_URL || "").trim() && (
          <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <strong className="font-semibold text-amber-300">External Flasher Host Not Set:</strong>{" "}
            Set <code>NEXT_PUBLIC_FLASHER_BASE_URL</code> to your separate user flasher hosting URL
            (e.g. <code>https://starxlabs-flash.vercel.app</code>) so generated links do not use the
            admin domain.
          </div>
        )}

        {/* Ephemeral Storage Warning Banner */}
        {storageMode === "ephemeral-tmp" && (
          <div className="mb-6 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <strong className="font-semibold text-amber-300">Ephemeral Storage Active:</strong>{" "}
            Uploaded firmwares are stored in temporary <code>/tmp</code> storage and will be lost
            between serverless invocations. Connect a Vercel Blob store (
            <code>BLOB_READ_WRITE_TOKEN</code>) for persistent storage.
          </div>
        )}

        {/* Newly Created Share Link Banner */}
        {activeTab === "firmwares" && createdShareId && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm">
            <div>
              <p className="font-medium text-emerald-300">Firmware ready! Share this direct user link:</p>
              <p className="mt-0.5 font-mono text-xs text-emerald-200/80">
                {getShareUrl(createdShareId)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyLink(createdShareId)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                {copiedId === createdShareId ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Link
                  </>
                )}
              </button>
              <Link
                href={`/flash/${createdShareId}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open
              </Link>
              <button
                type="button"
                onClick={() => setCreatedShareId(null)}
                className="rounded-lg p-1 text-emerald-300/70 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {activeTab === "settings" ? (
          <div className="space-y-6">
            {adminMsg && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs ${
                  adminMsg.type === "ok"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                    : "border-rose-500/30 bg-rose-500/10 text-rose-200"
                }`}
              >
                {adminMsg.text}
              </div>
            )}

            {/* Add New Admin */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
              <div className="mb-4 flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-indigo-400" />
                <h2 className="text-sm font-semibold text-white">Add New Admin</h2>
              </div>
              <form onSubmit={handleCreateAdmin} className="grid gap-3 sm:grid-cols-4">
                <input
                  required
                  value={newAdminUsername}
                  onChange={(e) => setNewAdminUsername(e.target.value)}
                  placeholder="Username (e.g. alex)"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
                <input
                  required
                  type="password"
                  value={newAdminPassword}
                  onChange={(e) => setNewAdminPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
                <input
                  required
                  type="password"
                  value={newAdminConfirm}
                  onChange={(e) => setNewAdminConfirm(e.target.value)}
                  placeholder="Confirm password"
                  className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {creatingAdmin ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  Add Admin
                </button>
              </form>
            </section>

            {/* Admin Users List */}
            <section className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/50">
              <div className="flex items-center gap-2 border-b border-zinc-800 px-6 py-4">
                <Users className="h-4 w-4 text-indigo-400" />
                <h2 className="text-sm font-semibold text-white">Admin Accounts</h2>
              </div>
              {loadingAdmins ? (
                <div className="flex items-center gap-2 p-6 text-sm text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading admins...
                </div>
              ) : (
                <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="border-b border-zinc-800 bg-zinc-900/80 text-xs uppercase text-zinc-400">
                    <tr>
                      <th className="px-6 py-3">Username</th>
                      <th className="px-6 py-3">Created</th>
                      <th className="px-6 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {admins.map((admin) => {
                      const isSelf = currentUser?.id === admin.id;
                      return (
                        <tr key={admin.id} className="hover:bg-zinc-900/60">
                          <td className="px-6 py-3.5 font-medium text-white">
                            {admin.username}
                            {isSelf && (
                              <span className="ml-2 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[11px] text-indigo-300">
                                You
                              </span>
                            )}
                          </td>
                          <td className="px-6 py-3.5 text-xs text-zinc-400">
                            {new Date(admin.createdAt).toLocaleDateString()}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setPwModalAdmin(admin);
                                  setPwModalValue("");
                                  setPwModalConfirm("");
                                  setPwModalError("");
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-xs text-zinc-300 hover:border-zinc-700 hover:text-white"
                              >
                                <KeyRound className="h-3 w-3" />
                                Password
                              </button>
                              <button
                                type="button"
                                disabled={isSelf || admins.length <= 1}
                                onClick={() => void handleDeleteAdmin(admin)}
                                className="rounded-lg border border-zinc-800 p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-40"
                                title={
                                  isSelf
                                    ? "Cannot delete your own active account"
                                    : "Remove admin"
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              )}
            </section>

            {/* Deployment Info */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 text-xs text-zinc-400">
              <h2 className="mb-3 text-sm font-semibold text-white">Hosting Configuration</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <span className="text-zinc-500">Storage Backend:</span>{" "}
                  <code className="text-zinc-200">{storageMode}</code>
                </div>
                <div>
                  <span className="text-zinc-500">User Flasher Base URL:</span>{" "}
                  <code className="text-zinc-200">
                    {(process.env.NEXT_PUBLIC_FLASHER_BASE_URL || "").trim() || "(not configured)"}
                  </code>
                </div>
              </div>
            </section>
          </div>
        ) : loading ? (
          <div className="flex items-center gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-8 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading firmwares...
          </div>
        ) : firmwares.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center">
            <Cpu className="mx-auto mb-3 h-8 w-8 text-zinc-500" />
            <p className="text-sm font-medium text-zinc-300">No firmwares uploaded yet</p>
            <p className="mt-1 text-xs text-zinc-500">
              Click &ldquo;Add Firmware&rdquo; to upload an ESP32 (.bin) or Arduino Uno (.bin / .hex) file.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/50">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-zinc-800 bg-zinc-900/80 text-xs uppercase text-zinc-400">
                <tr>
                  <th className="px-4 py-3">Firmware</th>
                  <th className="px-4 py-3">Board</th>
                  <th className="px-4 py-3">File</th>
                  <th className="px-4 py-3">Admin Config</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">User Link</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70">
                {firmwares.map((fw) => (
                  <tr key={fw.id} className="hover:bg-zinc-900/60">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-white">
                        {fw.name}{" "}
                        <span className="ml-1 rounded bg-zinc-800 px-1.5 py-0.5 text-xs text-zinc-300">
                          v{fw.version}
                        </span>
                      </div>
                      {fw.description && (
                        <div className="mt-0.5 text-xs text-zinc-400">{fw.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          fw.boardType === "esp32"
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-sky-500/15 text-sky-300"
                        }`}
                      >
                        {fw.boardType === "esp32" ? "ESP32" : "Arduino Uno"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-300">
                      <div className="font-mono">{fw.fileName}</div>
                      <div className="flex flex-wrap items-center gap-1.5 text-zinc-500">
                        <span>
                          .{fw.fileFormat} • {formatBytes(fw.fileSize)}
                        </span>
                        {fw.variants && fw.variants.length > 1 && (
                          <span className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                            {fw.variants.length} files
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-zinc-400">
                      {fw.boardType === "esp32" && fw.espConfig ? (
                        <div>
                          {fw.espConfig.baudRate} baud • Offset {fw.espConfig.flashOffset}
                          <div>
                            {fw.espConfig.flashMode.toUpperCase()} / {fw.espConfig.flashFreq} /{" "}
                            {fw.espConfig.flashSize}
                            {fw.espConfig.eraseAll ? " • EraseAll" : ""}
                          </div>
                        </div>
                      ) : fw.unoConfig ? (
                        <div>
                          {fw.unoConfig.baudRate} baud •{" "}
                          {fw.unoConfig.verifyAfterFlash ? "Verify ON" : "Verify OFF"}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => handleToggleEnabled(fw)}
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          fw.enabled
                            ? "bg-indigo-500/20 text-indigo-300"
                            : "bg-zinc-800 text-zinc-400"
                        }`}
                      >
                        {fw.enabled ? "Enabled" : "Hidden"}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(fw.slug || fw.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-xs text-zinc-300 hover:border-indigo-500/50 hover:text-white"
                          title="Copy direct user flasher link"
                        >
                          {copiedId === (fw.slug || fw.id) ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-400" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3 text-indigo-400" />
                              Copy Link
                            </>
                          )}
                        </button>
                        <Link
                          href={`/flash/${fw.slug || fw.id}`}
                          target="_blank"
                          className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:border-zinc-700 hover:text-white"
                          title="Open user link"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openVariantsModal(fw)}
                          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 px-2 py-1.5 text-xs text-indigo-300 hover:border-indigo-500/50 hover:bg-indigo-500/10"
                          title="Manage multiple .bin / .hex files for this link"
                        >
                          <Layers className="h-3.5 w-3.5" />
                          Files{fw.variants && fw.variants.length > 1 ? ` (${fw.variants.length})` : ""}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(fw)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-white"
                          title="Edit"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(fw)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manage Multiple Firmware Files Modal */}
      {variantsModalFw && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  Manage Files — {variantsModalFw.name}
                </h2>
                <p className="text-xs text-zinc-400">
                  Add 2 or more .bin / .hex files under this single share link. Users will get a
                  popup to pick which code to upload.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantsModalFw(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Existing Files */}
            <div className="mb-5 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Files in this Link
              </p>
              {(variantsModalFw.variants && variantsModalFw.variants.length > 0
                ? variantsModalFw.variants
                : [
                    {
                      id: `${variantsModalFw.id}-primary`,
                      label:
                        variantsModalFw.fileName.replace(/\.(bin|hex)$/i, "") || "Primary Firmware",
                      boardType: variantsModalFw.boardType,
                      fileName: variantsModalFw.fileName,
                      fileFormat: variantsModalFw.fileFormat,
                      fileSize: variantsModalFw.fileSize,
                      storedFileName: variantsModalFw.storedFileName,
                    },
                  ]
              ).map((v, idx) => {
                const isMulti = Boolean(
                  variantsModalFw.variants && variantsModalFw.variants.length > 1
                );
                return (
                  <div
                    key={v.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[10px] text-zinc-300">
                          #{idx + 1}
                        </span>
                        <span className="text-sm font-medium text-white">{v.label}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            v.boardType === "esp32"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-sky-500/15 text-sky-300"
                          }`}
                        >
                          {v.boardType === "esp32" ? "ESP32" : "Arduino Uno"}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono text-zinc-500">
                        {v.fileName} • {formatBytes(v.fileSize)}
                      </div>
                    </div>
                    {variantsModalFw.variants && variantsModalFw.variants.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleRenameVariant(v.id, v.label)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-zinc-300 hover:border-zinc-700 hover:text-white"
                          title="Rename display name"
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={!isMulti}
                          onClick={() => void handleDeleteVariant(v.id, v.label)}
                          className="rounded-lg border border-zinc-800 p-1.5 text-rose-400 hover:border-rose-500/40 hover:bg-rose-500/10 disabled:opacity-40"
                          title="Remove file"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add Another File Form */}
            <form
              onSubmit={handleAddVariant}
              className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
                Add Another .bin / .hex File
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">
                    Display Name (shown to users)
                  </label>
                  <input
                    required
                    value={variantLabel}
                    onChange={(e) => setVariantLabel(e.target.value)}
                    placeholder="e.g. Code 2 — Calibration"
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-zinc-400">Target Board</label>
                  <select
                    value={variantBoardType}
                    onChange={(e) => setVariantBoardType(e.target.value as BoardType)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  >
                    <option value="esp32">ESP32 (.bin)</option>
                    <option value="arduino-uno">Arduino Uno (.bin / .hex)</option>
                  </select>
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-900/70 px-4 py-3 text-sm text-zinc-300 hover:border-indigo-500">
                <Upload className="h-4 w-4 text-indigo-400" />
                <span>{variantFile ? variantFile.name : "Choose .bin or .hex file"}</span>
                <input
                  type="file"
                  accept=".bin,.hex"
                  onChange={(e) => {
                    void handleVariantFileSelect(e.target.files?.[0] ?? null);
                  }}
                  className="hidden"
                />
              </label>

              {variantDetectedSummary && (
                <p className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                  Auto-detected: {variantDetectedSummary}
                </p>
              )}

              {variantError && <p className="text-xs text-rose-400">{variantError}</p>}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setVariantsModalFw(null)}
                  className="rounded-xl border border-zinc-800 px-4 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={variantSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {variantSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  Upload &amp; Add File
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Admin Password Modal */}
      {pwModalAdmin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Change Password — {pwModalAdmin.username}
              </h2>
              <button
                type="button"
                onClick={() => setPwModalAdmin(null)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateAdminPassword} className="space-y-3">
              <input
                required
                type="password"
                value={pwModalValue}
                onChange={(e) => setPwModalValue(e.target.value)}
                placeholder="New password (min 6 chars)"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
              <input
                required
                type="password"
                value={pwModalConfirm}
                onChange={(e) => setPwModalConfirm(e.target.value)}
                placeholder="Confirm new password"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
              />
              {pwModalError && <p className="text-xs text-rose-400">{pwModalError}</p>}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPwModalAdmin(null)}
                  className="rounded-xl border border-zinc-800 px-3.5 py-1.5 text-xs text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwModalSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {pwModalSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">
                {editing ? "Edit Firmware" : "Add New Firmware"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Name</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => {
                      const val = e.target.value;
                      setName(val);
                      if (!slugTouched) {
                        setSlug(toSlugPreview(val));
                      }
                    }}
                    placeholder="e.g. Blink Code"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Version</label>
                  <input
                    required
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                    placeholder="1.0.0"
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  External Link Slug
                </label>
                <div className="flex items-center overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 focus-within:border-indigo-500">
                  <span className="border-r border-zinc-800 bg-zinc-900/70 px-3 py-2 font-mono text-xs text-zinc-400">
                    /flash/
                  </span>
                  <input
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                    }}
                    placeholder="blink-code"
                    className="w-full bg-transparent px-3 py-2 font-mono text-sm text-white outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">Description</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description shown to end-users"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-300">Target Board</label>
                  <select
                    value={boardType}
                    onChange={(e) => setBoardType(e.target.value as BoardType)}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-indigo-500"
                  >
                    <option value="esp32">ESP32 (.bin)</option>
                    <option value="arduino-uno">Arduino Uno (.bin / .hex)</option>
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setEnabled(e.target.checked)}
                      className="h-4 w-4 rounded border-zinc-700 bg-zinc-950 text-indigo-600"
                    />
                    Visible to users
                  </label>
                </div>
              </div>

              {/* File Picker */}
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-300">
                  Firmware File {editing ? "(leave empty to keep current)" : ""}
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 bg-zinc-950/70 px-4 py-4 text-sm text-zinc-300 hover:border-indigo-500">
                  <Upload className="h-4 w-4 text-indigo-400" />
                  <span>
                    {file
                      ? file.name
                      : editing
                      ? `Current: ${editing.fileName}`
                      : boardType === "esp32"
                      ? "Choose .bin file"
                      : "Choose .bin or .hex file"}
                  </span>
                  <input
                    type="file"
                    accept=".bin,.hex"
                    onChange={(e) => {
                      void handleFileSelect(e.target.files?.[0] ?? null);
                    }}
                    className="hidden"
                  />
                </label>
                {detectedSummary && (
                  <p className="mt-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-300">
                    Auto-detected: {detectedSummary}
                  </p>
                )}
              </div>

              {/* Optional Board-Specific Admin Configuration (auto-configured by default) */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  {showAdvanced
                    ? "Hide Advanced Flash Settings"
                    : "Show Advanced Flash Settings (optional — auto-configured)"}
                </button>
              </div>

              {showAdvanced && (
                boardType === "esp32" ? (
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      ESP32 Flash Configuration
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Baud Rate</label>
                        <select
                          value={espBaudRate}
                          onChange={(e) => setEspBaudRate(Number(e.target.value))}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-white"
                        >
                          <option value={115200}>115200</option>
                          <option value={230400}>230400</option>
                          <option value={460800}>460800</option>
                          <option value={921600}>921600</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Flash Offset (Hex)</label>
                        <input
                          value={espFlashOffset}
                          onChange={(e) => setEspFlashOffset(e.target.value)}
                          placeholder="0x0 or 0x10000"
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-sm text-white"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Flash Mode</label>
                        <select
                          value={espFlashMode}
                          onChange={(e) => setEspFlashMode(e.target.value as FlashMode)}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-white"
                        >
                          <option value="keep">Keep / Auto</option>
                          <option value="dio">DIO</option>
                          <option value="qio">QIO</option>
                          <option value="dout">DOUT</option>
                          <option value="qout">QOUT</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Flash Freq</label>
                        <select
                          value={espFlashFreq}
                          onChange={(e) => setEspFlashFreq(e.target.value as FlashFreq)}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-white"
                        >
                          <option value="keep">Keep / Auto</option>
                          <option value="40m">40 MHz</option>
                          <option value="80m">80 MHz</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Flash Size</label>
                        <select
                          value={espFlashSize}
                          onChange={(e) => setEspFlashSize(e.target.value as FlashSize)}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-white"
                        >
                          <option value="keep">Keep / Auto</option>
                          <option value="2MB">2 MB</option>
                          <option value="4MB">4 MB</option>
                          <option value="8MB">8 MB</option>
                          <option value="16MB">16 MB</option>
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                          <input
                            type="checkbox"
                            checked={espEraseAll}
                            onChange={(e) => setEspEraseAll(e.target.checked)}
                            className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                          />
                          Erase all flash first
                        </label>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-400">
                      Arduino Uno Configuration
                    </p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="mb-1 block text-xs text-zinc-400">Baud Rate</label>
                        <select
                          value={unoBaudRate}
                          onChange={(e) => setUnoBaudRate(Number(e.target.value))}
                          className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-sm text-white"
                        >
                          <option value={115200}>115200 (Optiboot)</option>
                          <option value={57600}>57600 (Legacy)</option>
                        </select>
                      </div>
                      <div className="flex items-end pb-1">
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                          <input
                            type="checkbox"
                            checked={unoVerifyAfterFlash}
                            onChange={(e) => setUnoVerifyAfterFlash(e.target.checked)}
                            className="h-4 w-4 rounded border-zinc-700 bg-zinc-900"
                          />
                          Verify flash after upload
                        </label>
                      </div>
                    </div>
                  </div>
                )
              )}

              {formError && <p className="text-xs text-rose-400">{formError}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-zinc-800 px-4 py-2 text-sm text-zinc-300 hover:bg-zinc-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editing ? "Save Changes" : "Upload & Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
