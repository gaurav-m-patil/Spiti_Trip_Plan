import { Check, UserCheck } from "lucide-react";
import type { Member } from "../types/trip";

interface WhoAreYouModalProps {
  open: boolean;
  members: Member[];
  currentUserId: string;
  isDark: boolean;
  onSelect: (memberId: string) => void;
  onClose?: () => void;
  canDismiss: boolean;
}

export function WhoAreYouModal({
  open,
  members,
  currentUserId,
  isDark,
  onSelect,
  onClose,
  canDismiss
}: WhoAreYouModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
      onClick={() => canDismiss && onClose?.()}
    >
      <div
        className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl ${
          isDark
            ? "border-slate-800 bg-slate-950 text-slate-100"
            : "border-slate-200 bg-white text-slate-900"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-400">
            <UserCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Who are you?</h2>
            <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Expenses you log will default to you as payer. Switch anytime.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {members.map((m) => {
            const active = m.id === currentUserId;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelect(m.id)}
                className={`flex items-center justify-between rounded-xl border p-3 text-left transition active:scale-[0.98] ${
                  active
                    ? "border-cyan-400 bg-cyan-500/15"
                    : isDark
                    ? "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                    : "border-slate-200 bg-slate-50 hover:border-slate-300"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                    style={{ backgroundColor: m.color }}
                  >
                    {m.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{m.name}</div>
                    <div className={`truncate text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {m.upiId ? "UPI linked" : "No UPI"}
                    </div>
                  </div>
                </div>
                {active && <Check className="h-4 w-4 shrink-0 text-cyan-400" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
