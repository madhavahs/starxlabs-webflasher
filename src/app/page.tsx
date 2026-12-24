import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getAppRole } from "@/lib/runtime-config";

export default function RootPage() {
  if (getAppRole() === "admin") {
    redirect("/admin");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/30 via-zinc-950 to-zinc-950 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-8 text-center shadow-2xl backdrop-blur">
        <img
          src="/logo.jpeg"
          alt="StarxLabs"
          className="mx-auto mb-4 h-20 w-20 rounded-full object-cover ring-1 ring-sky-500/40"
        />
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-400">
          StarxLabs WebFlasher
        </p>
        <h1 className="mt-2 text-xl font-semibold text-white">Direct Link Required</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Please open the direct firmware flashing link provided by your administrator.
        </p>
        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-zinc-500">
          <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
          <span>Direct USB browser flashing</span>
        </div>
      </div>
    </div>
  );
}
