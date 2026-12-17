import { useEffect, useState } from "react";
import {
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  User,
  UserPlus,
  Users,
  Wallet,
  X
} from "lucide-react";
import { DEFAULT_MEMBERS, DEFAULT_PACKAGE_TIERS, MEMBER_COLOR_PALETTE } from "../lib/constants";
import { formatINR, toPaise } from "../lib/currency";
import { decodeAdminPin, DEMO_PIN, DEMO_PIN_HASH, encodeAdminPin, hashPin } from "../lib/pin";
import type { KittyContributionDoc, Member, TripMetaDoc } from "../types/trip";

interface SettingsDrawerProps {
  open: boolean;
  meta: TripMetaDoc;
  currentUser: Member;
  kitty: KittyContributionDoc[];
  kittyTotalInPaise: number;
  kittySpentPaise: number;
  kittyRemainingPaise: number;
  quotaReads: number;
  quotaWrites: number;
  isDark: boolean;
  onClose: () => void;
  onSaveMeta: (nextMeta: TripMetaDoc, options?: { replaceAllPins?: boolean }) => Promise<void>;
  onResetMemberPin: (memberId: string) => Promise<void>;
  onAddKitty: (memberId: string, amountPaise: number, note?: string) => Promise<void>;
  onDeleteKitty: (id: string) => Promise<void>;
}

export function SettingsDrawer({
  open,
  meta,
  currentUser,
  kitty,
  kittyTotalInPaise,
  kittySpentPaise,
  kittyRemainingPaise,
  quotaReads,
  quotaWrites,
  isDark,
  onClose,
  onSaveMeta,
  onResetMemberPin,
  onAddKitty,
  onDeleteKitty
}: SettingsDrawerProps) {
  const isOrganizer = currentUser.role === "organizer" || currentUser.id === "m1";

  // My Profile state (scoped strictly to currentUser)
  const [myName, setMyName] = useState(currentUser.name);
  const [myInitials, setMyInitials] = useState(currentUser.initials);
  const [myUpiId, setMyUpiId] = useState(currentUser.upiId ?? "");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

  // Organizer-only state
  const [members, setMembers] = useState<Member[]>(meta.members);
  const [budgetInput, setBudgetInput] = useState(String(meta.budgetPaise / 100));
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});

  // Common Kitty
  const [kittyMemberId, setKittyMemberId] = useState(currentUser.id);
  const [kittyAmountInput, setKittyAmountInput] = useState("5000");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMyName(currentUser.name);
    setMyInitials(currentUser.initials);
    setMyUpiId(currentUser.upiId ?? "");
    setNewPin("");
    setConfirmPin("");
    setPinError(null);
    setMembers(meta.members);
    setBudgetInput(String(meta.budgetPaise / 100));
    setKittyMemberId(currentUser.id);
  }, [currentUser, meta, open]);

  if (!open) return null;

  async function handleSaveMyProfile(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);

    let updatedPinHash = currentUser.pinHash;
    let updatedAdminPinEnc = currentUser.adminPinEnc;
    let updatedMustChange = currentUser.mustChangePin;

    if (newPin.length > 0 || confirmPin.length > 0) {
      if (!/^\d{4}$/.test(newPin)) {
        setPinError("New PIN must be 4 digits");
        return;
      }
      if (newPin === DEMO_PIN) {
        setPinError("Personal PIN cannot be 1234");
        return;
      }
      if (newPin !== confirmPin) {
        setPinError("New PIN and Confirm PIN do not match");
        return;
      }
      updatedPinHash = await hashPin(newPin);
      updatedAdminPinEnc = encodeAdminPin(newPin);
      updatedMustChange = false;
    }

    setSaving(true);
    try {
      const nextMembers = meta.members.map((m) =>
        m.id === currentUser.id
          ? {
              ...m,
              name: myName.trim() || m.name,
              initials: (myInitials.trim() || myName.slice(0, 2)).toUpperCase().slice(0, 2),
              upiId: myUpiId.trim(),
              pinHash: updatedPinHash,
              ...(updatedAdminPinEnc ? { adminPinEnc: updatedAdminPinEnc } : {}),
              mustChangePin: updatedMustChange
            }
          : m
      );
      await onSaveMeta({ ...meta, members: nextMembers });
      setNewPin("");
      setConfirmPin("");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveOrganizerSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!isOrganizer) return;
    setSaving(true);
    try {
      const nextMembers = members.map((m) => ({
        ...m,
        name: m.name.trim() || m.id,
        initials: (m.initials.trim() || m.name.slice(0, 2)).toUpperCase().slice(0, 2),
        pinHash: m.pinHash || DEMO_PIN_HASH,
        mustChangePin: m.mustChangePin ?? true
      }));
      await onSaveMeta({
        ...meta,
        members: nextMembers,
        budgetPaise: Math.max(0, toPaise(parseFloat(budgetInput) || 0))
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  function handleAddMember() {
    if (!isOrganizer) return;
    const nextNum = members.length + 1;
    const id = `m_${Date.now().toString(36).slice(-4)}`;
    const color = MEMBER_COLOR_PALETTE[(nextNum - 1) % MEMBER_COLOR_PALETTE.length];
    setMembers((prev) => [
      ...prev,
      {
        id,
        name: `Traveler ${nextNum}`,
        initials: `T${nextNum}`,
        color,
        role: "member",
        upiId: "",
        pinHash: DEMO_PIN_HASH,
        mustChangePin: true,
        sharingTier: "3-sharing",
        goingTicketPaise: 0,
        returnTicketPaise: 0
      }
    ]);
  }

  function handleRemoveMember(id: string) {
    if (!isOrganizer || members.length <= 2 || id === currentUser.id) return;
    setMembers((prev) => prev.filter((m) => m.id !== id));
  }

  async function handleAddKitty(e: React.FormEvent) {
    e.preventDefault();
    const paise = toPaise(parseFloat(kittyAmountInput));
    if (paise <= 0) return;
    await onAddKitty(kittyMemberId, paise, "Common cash pool");
    setKittyAmountInput("");
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`h-full w-full max-w-md overflow-y-auto border-l p-5 shadow-2xl ${
          isDark ? "border-white/10 bg-[#0b1220] text-slate-100" : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className="flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
              style={{ backgroundColor: currentUser.color }}
            >
              {currentUser.initials}
            </span>
            <div>
              <h2 className="text-sm font-bold">{currentUser.name}&apos;s Settings</h2>
              <p className="text-[10px] text-slate-400">
                {isOrganizer ? "Organizer Account • Full Trip Controls" : "Private Profile & Security"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* 1. My Profile & Security (Strictly scoped to currentUser) */}
        <form
          onSubmit={handleSaveMyProfile}
          className={`mb-5 space-y-3 rounded-2xl border p-4 ${
            isDark ? "border-white/10 bg-white/[0.03]" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-400">
            <User className="h-4 w-4" /> My Profile &amp; 4-Digit PIN
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={myName}
              placeholder="My Name"
              onChange={(e) => setMyName(e.target.value)}
              className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold outline-none ${
                isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
              }`}
            />
            <input
              type="text"
              maxLength={2}
              value={myInitials}
              placeholder="IN"
              onChange={(e) => setMyInitials(e.target.value)}
              className={`w-14 rounded-xl border px-2 py-2 text-center text-xs font-bold uppercase outline-none ${
                isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
              }`}
            />
          </div>

          <input
            type="text"
            value={myUpiId}
            placeholder="My UPI ID (e.g. gaurav@okaxis)"
            onChange={(e) => setMyUpiId(e.target.value)}
            className={`w-full rounded-xl border px-3 py-2 text-xs outline-none ${
              isDark ? "border-white/10 bg-slate-950 text-slate-200" : "border-slate-200 bg-white"
            }`}
          />

          <div className="grid grid-cols-2 gap-2">
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                placeholder="New 4-digit PIN"
                onChange={(e) => {
                  setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                  setPinError(null);
                }}
                className={`w-full rounded-xl border py-2 pl-8 pr-2 text-xs outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                placeholder="Confirm PIN"
                onChange={(e) => {
                  setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4));
                  setPinError(null);
                }}
                className={`w-full rounded-xl border py-2 pl-8 pr-2 text-xs outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
          </div>

          {pinError && <p className="text-xs font-semibold text-rose-400">{pinError}</p>}

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-2.5 text-xs font-bold text-slate-950"
          >
            {saving ? "Saving..." : "Save My Profile"}
          </button>
        </form>

        {/* 2. Common Cash Pool (Kitty) */}
        <div className={`mb-5 rounded-2xl border p-4 ${isDark ? "border-emerald-500/25 bg-emerald-500/5" : "border-emerald-200 bg-emerald-50/50"}`}>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-400">
              <Wallet className="h-4 w-4" /> Common Cash Pool (Kitty)
            </span>
            <span className="text-sm font-extrabold tabular-nums text-emerald-400">
              {formatINR(kittyRemainingPaise)} left
            </span>
          </div>
          <p className={`mb-3 text-[11px] ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            Pooled: {formatINR(kittyTotalInPaise)} • Spent: {formatINR(kittySpentPaise)}
          </p>

          <form onSubmit={handleAddKitty} className="flex gap-1.5">
            <select
              value={kittyMemberId}
              onChange={(e) => setKittyMemberId(e.target.value)}
              className={`rounded-xl border px-2 py-1.5 text-xs outline-none ${
                isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-white"
              }`}
            >
              {meta.members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <input
              type="number"
              inputMode="decimal"
              placeholder="₹5000"
              value={kittyAmountInput}
              onChange={(e) => setKittyAmountInput(e.target.value)}
              className={`w-24 rounded-xl border px-2.5 py-1.5 text-xs font-semibold tabular-nums outline-none ${
                isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-white"
              }`}
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </form>

          {kitty.length > 0 && (
            <div className="mt-3 space-y-1.5">
              {kitty.map((k) => {
                const name = meta.members.find((m) => m.id === k.memberId)?.name ?? k.memberId;
                return (
                  <div
                    key={k.id}
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      isDark ? "bg-slate-900/70" : "bg-white"
                    }`}
                  >
                    <span>
                      <strong>{name}</strong> pooled {formatINR(k.amountPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteKitty(k.id)}
                      className="text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Organizer-Only Trip Controls (Hidden from non-organizers; no other member's PIN/UPI exposed) */}
        {isOrganizer && (
          <form
            onSubmit={handleSaveOrganizerSettings}
            className={`mb-5 space-y-3 rounded-2xl border p-4 ${
              isDark ? "border-amber-500/25 bg-amber-500/5" : "border-amber-200 bg-amber-50/40"
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                <Shield className="h-4 w-4" /> Organizer Trip Controls
              </div>
              <button
                type="button"
                onClick={handleAddMember}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300"
              >
                <UserPlus className="h-3.5 w-3.5" /> Add Person
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] font-semibold uppercase text-slate-400">
                <Users className="h-3 w-3" /> Group Roster ({members.length})
              </div>
              {members.map((m, idx) => (
                <div key={m.id} className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={m.name}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                      )
                    }
                    className={`min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${
                      isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
                    }`}
                  />
                  <input
                    type="text"
                    maxLength={2}
                    value={m.initials}
                    onChange={(e) =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, initials: e.target.value } : item))
                      )
                    }
                    className={`w-10 shrink-0 rounded-lg border px-1.5 py-1.5 text-center text-xs font-bold uppercase outline-none ${
                      isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
                    }`}
                  />
                  {m.id !== currentUser.id && (() => {
                    const savedPin = m.mustChangePin ? DEMO_PIN : decodeAdminPin(m.adminPinEnc);
                    const isShown = Boolean(revealedPins[m.id]);
                    return (
                      <>
                        {savedPin && (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedPins((prev) => ({ ...prev, [m.id]: !prev[m.id] }))
                            }
                            title={`Reveal ${m.name}'s PIN`}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[10px] font-bold tabular-nums text-slate-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"
                          >
                            {isShown ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                            {isShown ? savedPin : "••••"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onResetMemberPin(m.id)}
                          title={`Reset ${m.name}'s PIN to 1234`}
                          className="shrink-0 whitespace-nowrap rounded-lg border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300 hover:bg-amber-500/20"
                        >
                          Reset PIN
                        </button>
                      </>
                    );
                  })()}
                  {members.length > 2 && m.id !== currentUser.id && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.id)}
                      aria-label="Remove traveler"
                      className="shrink-0 rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase text-slate-400">
                Total Group Trip Budget (₹)
              </label>
              <input
                type="number"
                inputMode="decimal"
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-amber-400 py-2 text-xs font-bold text-slate-950"
            >
              {saving ? "Saving..." : "Save Trip Roster & Budget"}
            </button>
          </form>
        )}

        {/* App Update & Reset Defaults (Reset Defaults is Organizer-only) */}
        <div className={`grid gap-2 ${isOrganizer ? "grid-cols-2" : "grid-cols-1"}`}>
          <button
            type="button"
            onClick={async () => {
              try {
                const reg = await navigator.serviceWorker?.getRegistration();
                await reg?.update();
              } catch {
                // Ignore if SW not registered
              }
              window.location.reload();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition active:scale-95 ${
              isDark ? "border-white/10 bg-white/5 text-cyan-300" : "border-slate-200 bg-slate-100 text-cyan-700"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh App
          </button>

          {isOrganizer && (
            <button
              type="button"
              onClick={async () => {
                setMembers(DEFAULT_MEMBERS);
                await onSaveMeta(
                  {
                    ...meta,
                    members: DEFAULT_MEMBERS,
                    packageTiers: DEFAULT_PACKAGE_TIERS
                  },
                  { replaceAllPins: true }
                );
                onClose();
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition active:scale-95 ${
                isDark ? "border-white/10 bg-white/5 text-amber-300" : "border-slate-200 bg-slate-100 text-amber-700"
              }`}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
            </button>
          )}
        </div>

        {/* Spark Quota Telemetry */}
        <div className={`mt-3 rounded-xl border p-3 text-[11px] ${isDark ? "border-white/10 bg-white/[0.02] text-slate-400" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
          <div className="flex items-center gap-1.5 font-semibold">
            <Database className="h-3.5 w-3.5 text-cyan-400" /> Firestore Quota (GP_SPT_expenses)
          </div>
          <div className="mt-1 tabular-nums">
            Session Reads: <strong>{quotaReads}</strong> / 50,000 • Writes: <strong>{quotaWrites}</strong> / 20,000
          </div>
        </div>
      </div>
    </div>
  );
}
