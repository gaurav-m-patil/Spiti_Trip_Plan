import { useState } from "react";
import { ArrowLeft, Check, KeyRound, Lock, ShieldAlert, ShieldCheck, UserCheck } from "lucide-react";
import { DEMO_PIN, DEMO_PIN_HASH, encodeAdminPin, hashPin, verifyPin } from "../lib/pin";
import type { Member } from "../types/trip";

interface WhoAreYouModalProps {
  open: boolean;
  members: Member[];
  currentUserId: string;
  cloudLoaded?: boolean;
  isDark: boolean;
  onSelect: (memberId: string) => void;
  onSetMemberPin: (memberId: string, pinHash: string, adminPinEnc: string) => Promise<void>;
  onClose?: () => void;
  canDismiss: boolean;
}

export function WhoAreYouModal({
  open,
  members,
  currentUserId,
  cloudLoaded = true,
  isDark,
  onSelect,
  onSetMemberPin,
  onClose,
  canDismiss
}: WhoAreYouModalProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [step, setStep] = useState<"verify" | "force-change">("verify");
  const [pinInput, setPinInput] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState(0);

  if (!open) return null;

  function triggerNudge(msg: string) {
    setError(msg);
    setShaking(true);
    try {
      navigator.vibrate?.([40, 30, 40]);
    } catch {
      // Ignore if vibration unsupported
    }
    setTimeout(() => setShaking(false), 380);
  }

  const selectedMember = selectedMemberId
    ? members.find((m) => m.id === selectedMemberId) ?? null
    : null;

  const isFirstLogin = (m: Member) =>
    m.mustChangePin === true || !m.pinHash || m.pinHash === DEMO_PIN_HASH;

  function handlePickMember(m: Member) {
    setSelectedMemberId(m.id);
    setStep("verify");
    setPinInput("");
    setNewPin("");
    setConfirmPin("");
    setError(null);
  }

  async function verifyPinValue(pin: string) {
    if (!selectedMember || busy) return;
    const now = Date.now();
    if (lockedUntil > now) {
      const secs = Math.ceil((lockedUntil - now) / 1000);
      triggerNudge(`Too many attempts. Wait ${secs}s`);
      setPinInput("");
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      triggerNudge("Enter a 4-digit numeric PIN");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const ok = await verifyPin(pin, selectedMember.pinHash);
      if (!ok) {
        const nextFails = failedAttempts + 1;
        setFailedAttempts(nextFails);
        if (nextFails >= 5) {
          setLockedUntil(Date.now() + 30000);
          setFailedAttempts(0);
          triggerNudge("5 wrong PINs — locked for 30s");
        } else {
          triggerNudge(`Incorrect PIN (${5 - nextFails} left)`);
        }
        setPinInput("");
        return;
      }

      setFailedAttempts(0);
      setLockedUntil(0);

      if (isFirstLogin(selectedMember)) {
        setStep("force-change");
        setPinInput("");
        return;
      }

      onSelect(selectedMember.id);
      setSelectedMemberId(null);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifySubmit(e: React.FormEvent) {
    e.preventDefault();
    await verifyPinValue(pinInput);
  }

  async function submitNewPinValues(nextNewPin: string, nextConfirmPin: string) {
    if (!selectedMember || busy) return;
    if (!/^\d{4}$/.test(nextNewPin)) {
      triggerNudge("New PIN must be 4 digits");
      return;
    }
    if (nextNewPin === DEMO_PIN) {
      triggerNudge("Choose a personal PIN different from 1234");
      return;
    }
    if (nextNewPin !== nextConfirmPin) {
      triggerNudge("PINs do not match");
      setConfirmPin("");
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const hashed = await hashPin(nextNewPin);
      const enc = encodeAdminPin(nextNewPin);
      await onSetMemberPin(selectedMember.id, hashed, enc);
      onSelect(selectedMember.id);
      setSelectedMemberId(null);
      setStep("verify");
    } finally {
      setBusy(false);
    }
  }

  async function handleForceChangeSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitNewPinValues(newPin, confirmPin);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
      onClick={() => {
        if (canDismiss) {
          setSelectedMemberId(null);
          setStep("verify");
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
                  Select your profile & unlock with your 4-digit PIN
                </p>
              </div>
            </div>

            {!cloudLoaded ? (
              <div className="py-8 text-center text-xs text-cyan-400">
                Syncing latest profiles &amp; PINs...
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-2.5">
              {members.map((m) => {
                const active = m.id === currentUserId;
                const firstTime = isFirstLogin(m);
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
                        <div className={`flex items-center gap-1 whitespace-nowrap text-[10px] ${firstTime ? "text-amber-400" : "text-emerald-400"}`}>
                          {firstTime ? (
                            <>
                              <KeyRound className="h-2.5 w-2.5" /> 1st Login
                            </>
                          ) : (
                            <>
                              <Lock className="h-2.5 w-2.5" /> PIN Active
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
            )}
          </>
        ) : step === "verify" ? (
          <form onSubmit={handleVerifySubmit} className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setSelectedMemberId(null);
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
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold">Enter 4-Digit PIN</h3>
              <p className={`mt-0.5 text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                {isFirstLogin(selectedMember)
                  ? `First-time login: enter demo PIN ${DEMO_PIN}`
                  : `Unlock ${selectedMember.name}'s account`}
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
                const next = e.target.value.replace(/\D/g, "").slice(0, 4);
                setPinInput(next);
                setError(null);
                if (next.length === 4) {
                  void verifyPinValue(next);
                }
              }}
              className={`w-full rounded-2xl border py-3 text-center text-2xl font-extrabold tracking-[0.75em] outline-none transition ${
                shaking ? "animate-pin-shake border-rose-500 ring-2 ring-rose-500/30" : ""
              } ${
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
              {busy ? "Verifying..." : "Continue"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForceChangeSubmit} className="space-y-3.5">
            <div className="text-center">
              <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <h3 className="text-base font-bold">Change Your Demo PIN</h3>
              <p className={`mt-0.5 text-xs ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Set a private 4-digit PIN for <strong>{selectedMember.name}</strong> (required on 1st login)
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-400">
                New 4-Digit PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                placeholder="••••"
                value={newPin}
                onChange={(e) => {
                  setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                  setError(null);
                }}
                className={`mt-1 w-full rounded-2xl border py-2.5 text-center text-xl font-extrabold tracking-[0.6em] outline-none ${
                  isDark
                    ? "border-white/15 bg-slate-900 text-white focus:border-cyan-400"
                    : "border-slate-300 bg-slate-50 text-slate-900"
                }`}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase text-slate-400">
                Confirm New PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                value={confirmPin}
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                  setError(null);
                }}
                className={`mt-1 w-full rounded-2xl border py-2.5 text-center text-xl font-extrabold tracking-[0.6em] outline-none ${
                  isDark
                    ? "border-white/15 bg-slate-900 text-white focus:border-cyan-400"
                    : "border-slate-300 bg-slate-50 text-slate-900"
                }`}
              />
            </div>

            {error && <p className="text-center text-xs font-semibold text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={busy || newPin.length !== 4 || confirmPin.length !== 4}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-3 text-sm font-bold text-slate-950 disabled:opacity-40"
            >
              <ShieldCheck className="h-4 w-4" />
              {busy ? "Saving PIN..." : "Save Personal PIN & Enter"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
