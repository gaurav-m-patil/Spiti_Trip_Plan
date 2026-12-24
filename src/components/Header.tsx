import { Mountain, Settings, Sun, Moon, Wifi, WifiOff, RefreshCw, HardDrive } from "lucide-react";
import type { Member, SyncStatus } from "../types/trip";

interface HeaderProps {
  tripName: string;
  currentUser: Member;
  syncStatus: SyncStatus;
  pendingCount: number;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenUserSwitcher: () => void;
  onOpenSettings: () => void;
}

export function Header({
  tripName,
  currentUser,
  syncStatus,
  pendingCount,
  isDark,
  onToggleTheme,
  onOpenUserSwitcher,
  onOpenSettings
}: HeaderProps) {
  const tripBadge = (() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(2027, 1, 6); // 06 Feb 2027
    const diffDays = Math.round((start.getTime() - today.getTime()) / 86400000);
    if (diffDays > 0) return { short: `${diffDays}d`, full: `${diffDays}d to Spiti` };
    const tripDay = Math.abs(diffDays);
    if (tripDay <= 8) {
      const stops = ["Delhi", "Rampur", "Tabo", "Kaza", "Kaza", "Kaza", "Kalpa", "Shimla", "Delhi"];
      return { short: `D${tripDay}`, full: `Day 0${tripDay} • ${stops[tripDay]}` };
    }
    return { short: "Done", full: "Trip Complete" };
  })();
  const statusConfig: Record<
    SyncStatus,
    { label: string; shortLabel: string; dotClass: string; pillClass: string; Icon: typeof Wifi }
  > = {
    "online-synced": {
      label: "Online • Synced",
      shortLabel: "Synced",
      dotClass: "bg-emerald-400",
      pillClass: isDark
        ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
        : "bg-emerald-50 text-emerald-700 border-emerald-200",
      Icon: Wifi
    },
    "offline-saved": {
      label: pendingCount > 0 ? `Offline • ${pendingCount} Saved` : "Offline • Saved Locally",
      shortLabel: pendingCount > 0 ? `Offline (${pendingCount})` : "Offline",
      dotClass: "bg-amber-400",
      pillClass: isDark
        ? "bg-amber-500/10 text-amber-300 border-amber-500/25"
        : "bg-amber-50 text-amber-700 border-amber-200",
      Icon: WifiOff
    },
    syncing: {
      label: pendingCount > 0 ? `Syncing (${pendingCount})...` : "Syncing...",
      shortLabel: "Syncing",
      dotClass: "bg-cyan-400 animate-pulse",
      pillClass: isDark
        ? "bg-cyan-500/10 text-cyan-300 border-cyan-500/25"
        : "bg-cyan-50 text-cyan-700 border-cyan-200",
      Icon: RefreshCw
    },
    "local-only": {
      label: "Local • Offline Mode",
      shortLabel: "Local",
      dotClass: "bg-slate-400",
      pillClass: isDark
        ? "bg-slate-800 text-slate-300 border-slate-700"
        : "bg-slate-100 text-slate-700 border-slate-300",
      Icon: HardDrive
    }
  };

  const st = statusConfig[syncStatus];
  const StatusIcon = st.Icon;

  return (
    <header
      className={`sticky top-0 z-30 border-b backdrop-blur-xl transition-colors ${
        isDark
          ? "border-slate-800/80 bg-[#070b14]/85"
          : "border-slate-200 bg-white/85"
      }`}
    >
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-sm ${
              isDark
                ? "bg-gradient-to-br from-cyan-400 to-emerald-500 text-slate-950"
                : "bg-slate-900 text-white"
            }`}
          >
            <Mountain className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1 overflow-hidden">
            <h1 className="truncate text-xs font-bold tracking-tight sm:text-base">
              {tripName}
            </h1>
            <div className="mt-0.5 flex items-center gap-1 overflow-hidden">
              <div
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${st.pillClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${st.dotClass}`} />
                <StatusIcon className="h-2.5 w-2.5 hidden sm:inline" />
                <span className="sm:hidden">{st.shortLabel}</span>
                <span className="hidden sm:inline">{st.label}</span>
              </div>
              <span
                className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${
                  isDark
                    ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-300"
                    : "border-teal-600/25 bg-teal-50 text-teal-800"
                }`}
              >
                <span className="sm:hidden">{tripBadge.short}</span>
                <span className="hidden sm:inline">{tripBadge.full}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenUserSwitcher}
            title="Switch active traveler"
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
              isDark
                ? "border-slate-700/80 bg-slate-900/90 text-slate-100 hover:border-cyan-500/50"
                : "border-slate-200 bg-slate-100 text-slate-800 hover:border-cyan-500"
            }`}
          >
            <span
              className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
              style={{ backgroundColor: currentUser.color }}
            >
              {currentUser.initials}
            </span>
            <span className="max-w-[68px] truncate">{currentUser.name}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
              isDark
                ? "border-slate-800 bg-slate-900/80 text-slate-300 hover:text-white"
                : "border-slate-200 bg-slate-100 text-slate-700 hover:text-slate-950"
            }`}
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Trip settings"
            className={`flex h-9 w-9 items-center justify-center rounded-xl border transition active:scale-95 ${
              isDark
                ? "border-slate-800 bg-slate-900/80 text-slate-300 hover:text-white"
                : "border-slate-200 bg-slate-100 text-slate-700 hover:text-slate-950"
            }`}
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
