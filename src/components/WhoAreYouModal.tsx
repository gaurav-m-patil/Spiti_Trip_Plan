import { useState } from "react";
import { ArrowLeft, Check, KeyRound, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { hashPin, verifyPin } from "../lib/pin";
import type { Member } from "../types/trip";

interface WhoAreYouModalProps {
  open: boolean;
  members: Member[];
  currentUserId: string;
  isDark: boolean;
  onSelect: (memberId: string) => void;
  onSetMemberPin: (memberId: string, pinHash: string) => Promise<void>;
  onClose?: () => void;
  canDismiss: boolean;
}

export function WhoAreYouModal({
  open,
  members,
  currentUserId,
  isDark,
  onSelect,
  onSetMemberPin,
  onClose,
  canDismiss
}: WhoAreYouModalProps) {
  const [selectedMember, setSelectedMember] = useState<Member | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  function handlePickMember(m: Member) {
    setSelectedMember(m);
    setPinInput("");
    setError(null);
  }

  async function handlePinSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedMember || busy) return;
    if (!/^\d{4}$/.test(pinInput)) {
      setError("Enter a 4-digit numeric PIN");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      if (selectedMember.pinHash) {
        const ok = await verifyPin(pinInput, selectedMember.pinHash);
        if (!ok) {
          setError("Incorrect 4-digit PIN");
          setPinInput("");
          return;
        }
        onSelect(selectedMember.id);
        setSelectedMember(null);
      } else {
        const hashed = await hashPin(pinInput);
        await onSetMemberPin(selectedMember.id, hashed);
        onSelect(selectedMember.id);
        setSelectedMember(null);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
      onClick={() => {
        if (canDismiss) {
          setSelectedMember(null);
          onClose?.();
        }
      }}
    >
      <div
        className={`w-full max-w-md rounded-3xl border p-5 shadow-2xl ${
          isDark
            ? "border-white/10 bg-[#0b1220] text-slate-100"
            : "border-slate-200 bg-white text-slate-900"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {!selectedMember ? (
          <>
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-400/20 to-emerald-400/20 text-cyan-400 ring-1 ring-cyan-400/30">
                <UserCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold tracking-tight">Who are you?</h2>
                <p className={`text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  Tap your profile to unlock with your 4-digit PIN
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
                    onClick={() => handlePickMember(m)}
                    className={`flex items-center justify-between rounded-2xl border p-3 text-left transition active:scale-[0.98] ${
                      active
                        ? "border-cyan-400/70 bg-cyan-500/15"
                        : isDark
                        ? "border-white/10 bg-white/[0.03] hover:border-white/20"
                        : "border-slate-200 bg-slate-50 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950 shadow-sm"
                        style={{ backgroundColor: m.color }}
                      >
                        {m.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold">{m.name}</div>
                        <div className={`flex items-center gap-1 text-[10px] ${m.pinHash ? "text-emerald-400" : "text-slate-400"}`}>
                          {m.pinHash ? (
                            <>
                              <Lock className="h-2.5 w-2.5" /> PIN locked
                            </>
                          ) : (
                            <>
                              <KeyRound className="h-2.5 w-2.5" /> Set PIN
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 shrink-0 text-cyan-400" />}
                  </button>
                );
              })}
            </div>
          </>
        ) : (
          <form onSubmit={handlePinSubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setSelectedMember(null);
                  setError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400 hover:text-slate-200"
              >
                <ArrowLeft className="h-4 w-4" /> Back
              </button>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold text-slate-950"
                style={{ backgroundColor: selectedMember.color }}
              >
                {selectedMember.name}
              </span>
            </div>

            <div className="text-center">
              <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-cyan-500/15 text-cyan-400">
                {selectedMember.pinHash ? <Lock className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
              </div>
              <h3 className="text-base font-bold">
                {selectedMember.pinHash ? "Enter Your 4-Digit PIN" : "Create a 4-Digit PIN"}
              </h3>
              <p className={`mt-0.5 text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                {selectedMember.pinHash
                  ? `Verify identity for ${selectedMember.name}`
                  : `Protect ${selectedMember.name}'s profile (or skip below)`}
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              placeholder="••••"
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4));
                setError(null);
              }}
              className={`w-full rounded-2xl border py-3 text-center text-2xl font-extrabold tracking-[0.75em] outline-none ${
                isDark
                  ? "border-white/15 bg-slate-900 text-white focus:border-cyan-400"
                  : "border-slate-300 bg-slate-50 text-slate-900 focus:border-cyan-500"
              }`}
            />

            {error && <p className="text-center text-xs font-semibold text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy || pinInput.length !== 4}
              className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-3 text-sm font-bold text-slate-950 disabled:opacity-40"
            >
              {busy
                ? "Verifying..."
                : selectedMember.pinHash
                ? "Unlock Profile"
                : "Set PIN & Continue"}
            </button>

            {!selectedMember.pinHash && (
              <button
                type="button"
                onClick={() => {
                  onSelect(selectedMember.id);
                  setSelectedMember(null);
                }}
                className="w-full py-1.5 text-center text-xs font-semibold text-slate-400 hover:text-slate-200"
              >
                Skip PIN for now
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
