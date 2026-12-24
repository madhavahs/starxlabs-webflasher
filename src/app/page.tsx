import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getAppRole } from "@/lib/runtime-config";

export default function RootPage() {
  if (getAppRole() === "admin") {
    redirect("/admin");
  }

  return (
    <div className="flex min-h-screen w-full flex-col justify-between bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/30 via-zinc-950 to-zinc-950 px-4 py-6 sm:px-8 sm:py-10">
      <header className="mx-auto flex w-full max-w-6xl items-center gap-3">
        <img
          src="/logo.jpeg"
          alt="StarxLabs"
          className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-sky-500/40"
        />
        <div>
          <p className="font-display text-sm font-semibold tracking-wide text-white">StarxLabs</p>
          <p className="text-xs text-sky-400">WebFlasher</p>
        </div>
      </header>

      <main className="mx-auto my-8 w-full max-w-xl rounded-2xl border border-zinc-800/90 bg-zinc-900/60 p-6 text-center shadow-2xl backdrop-blur sm:p-10">
        <img
          src="/logo.jpeg"
          alt="StarxLabs"
          className="mx-auto mb-5 h-24 w-24 rounded-full object-cover ring-2 ring-sky-500/40 sm:h-28 sm:w-28"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-400">
          StarxLabs WebFlasher
        </p>
        <h1 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          Direct Link Required
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-400 sm:text-base">
          Please open the direct firmware flashing link provided by your administrator to connect
          and update your device.
        </p>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl items-center justify-center gap-2 text-xs text-zinc-500">
        <ShieldCheck className="h-3.5 w-3.5 text-zinc-400" />
        <span>StarxLabs WebFlasher • Direct USB browser flashing</span>
      </footer>
    </div>
  );
}
