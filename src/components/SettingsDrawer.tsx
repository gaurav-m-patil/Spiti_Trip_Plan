import { useEffect, useState } from "react";
import { Database, KeyRound, Plus, RefreshCw, RotateCcw, Trash2, UserPlus, Users, Wallet, X } from "lucide-react";
import { DEFAULT_MEMBERS, DEFAULT_PACKAGE_TIERS, MEMBER_COLOR_PALETTE } from "../lib/constants";
import { formatINR, toPaise } from "../lib/currency";
import { hashPin } from "../lib/pin";
import type { KittyContributionDoc, Member, TripMetaDoc } from "../types/trip";

interface SettingsDrawerProps {
  open: boolean;
  meta: TripMetaDoc;
  kitty: KittyContributionDoc[];
  kittyTotalInPaise: number;
  kittySpentPaise: number;
  kittyRemainingPaise: number;
  quotaReads: number;
  quotaWrites: number;
  isDark: boolean;
  onClose: () => void;
  onSaveMeta: (nextMeta: TripMetaDoc) => Promise<void>;
  onAddKitty: (memberId: string, amountPaise: number, note?: string) => Promise<void>;
  onDeleteKitty: (id: string) => Promise<void>;
}

export function SettingsDrawer({
  open,
  meta,
  kitty,
  kittyTotalInPaise,
  kittySpentPaise,
  kittyRemainingPaise,
  quotaReads,
  quotaWrites,
  isDark,
  onClose,
  onSaveMeta,
  onAddKitty,
  onDeleteKitty
}: SettingsDrawerProps) {
  const [members, setMembers] = useState<Member[]>(meta.members);
  const [budgetInput, setBudgetInput] = useState(String(meta.budgetPaise / 100));
  const [kittyMemberId, setKittyMemberId] = useState(meta.members[0]?.id ?? "m1");
  const [kittyAmountInput, setKittyAmountInput] = useState("5000");
  const [savingMeta, setSavingMeta] = useState(false);
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setMembers(meta.members);
    setBudgetInput(String(meta.budgetPaise / 100));
  }, [meta]);

  if (!open) return null;

  async function handleSaveMeta(e: React.FormEvent) {
    e.preventDefault();
    setSavingMeta(true);
    try {
      const updatedMembers = await Promise.all(
        members.map(async (m) => {
          const draftPin = pinDrafts[m.id]?.trim() ?? "";
          let nextPinHash = m.pinHash;
          if (/^\d{4}$/.test(draftPin)) {
            nextPinHash = await hashPin(draftPin);
          }
          const cleanMember: Member = {
            ...m,
            name: m.name.trim() || m.id,
            initials: (m.initials.trim() || m.name.slice(0, 2)).toUpperCase().slice(0, 2),
            upiId: m.upiId?.trim() ?? ""
          };
          if (nextPinHash) cleanMember.pinHash = nextPinHash;
          else delete cleanMember.pinHash;
          return cleanMember;
        })
      );
      await onSaveMeta({
        ...meta,
        members: updatedMembers,
        budgetPaise: Math.max(0, toPaise(parseFloat(budgetInput) || 0))
      });
      setPinDrafts({});
      onClose();
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleAddKitty(e: React.FormEvent) {
    e.preventDefault();
    const paise = toPaise(parseFloat(kittyAmountInput));
    if (paise <= 0) return;
    await onAddKitty(kittyMemberId, paise, "Common cash pool");
    setKittyAmountInput("");
  }

  function handleAddMember() {
    const nextNum = members.length + 1;
    const id = `m_${Date.now().toString(36).slice(-4)}`;
    const color = MEMBER_COLOR_PALETTE[(nextNum - 1) % MEMBER_COLOR_PALETTE.length];
    setMembers((prev) => [
      ...prev,
      {
        id,
        name: `Friend ${nextNum}`,
        initials: `F${nextNum}`,
        color,
        upiId: "",
        sharingTier: "3-sharing",
        ticketPaise: 0
      }
    ]);
  }

  function handleRemoveMember(id: string) {
    if (members.length <= 2) return;
    setMembers((prev) => prev.filter((m) => m.id !== id));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`h-full w-full max-w-md overflow-y-auto border-l p-5 shadow-2xl ${
          isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-white text-slate-900"
        }`}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold">Trip Settings & Common Kitty</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800/50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Common Cash Pool (Kitty) */}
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
                isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"
              }`}
            >
              {members.map((m) => (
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
                isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-white"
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
                const name = members.find((m) => m.id === k.memberId)?.name ?? k.memberId;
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

        {/* Members & Budget */}
        <form onSubmit={handleSaveMeta} className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Users className="h-3.5 w-3.5" /> {members.length} Travelers & UPI IDs
            </div>
            <button
              type="button"
              onClick={handleAddMember}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-300"
            >
              <UserPlus className="h-3.5 w-3.5" /> Add Person
            </button>
          </div>

          {members.map((m, idx) => (
            <div
              key={m.id}
              className={`space-y-2 rounded-xl border p-3 ${
                isDark ? "border-slate-800 bg-slate-900/60" : "border-slate-200 bg-slate-50"
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={m.name}
                  placeholder="Name"
                  onChange={(e) =>
                    setMembers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                    )
                  }
                  className={`flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold outline-none ${
                    isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                  }`}
                />
                <input
                  type="text"
                  maxLength={2}
                  value={m.initials}
                  placeholder="IN"
                  onChange={(e) =>
                    setMembers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, initials: e.target.value } : item))
                    )
                  }
                  className={`w-14 rounded-lg border px-2 py-1.5 text-center text-xs font-bold uppercase outline-none ${
                    isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                  }`}
                />
                {members.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveMember(m.id)}
                    aria-label="Remove traveler"
                    className="rounded-lg p-1.5 text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={m.upiId ?? ""}
                placeholder="Optional UPI ID (e.g. name@okaxis)"
                onChange={(e) =>
                  setMembers((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, upiId: e.target.value } : item))
                  )
                }
                className={`w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none ${
                  isDark ? "border-slate-800 bg-slate-950 text-slate-300" : "border-slate-200 bg-white"
                }`}
              />
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={pinDrafts[m.id] ?? ""}
                    placeholder={m.pinHash ? "New 4-digit PIN (PIN set)" : "Set 4-digit PIN"}
                    onChange={(e) =>
                      setPinDrafts((prev) => ({
                        ...prev,
                        [m.id]: e.target.value.replace(/\D/g, "").slice(0, 4)
                      }))
                    }
                    className={`w-full rounded-lg border py-1.5 pl-7 pr-2.5 text-xs outline-none ${
                      isDark ? "border-slate-800 bg-slate-950 text-slate-300" : "border-slate-200 bg-white"
                    }`}
                  />
                </div>
                {m.pinHash && (
                  <button
                    type="button"
                    onClick={() =>
                      setMembers((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, pinHash: undefined } : item))
                      )
                    }
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold text-rose-300"
                  >
                    Clear PIN
                  </button>
                )}
              </div>
            </div>
          ))}

          <div>
            <label className="block text-[11px] font-semibold uppercase text-slate-400">
              Total Group Trip Budget (₹)
            </label>
            <input
              type="number"
              inputMode="decimal"
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
              }`}
            />
          </div>

          <button
            type="submit"
            disabled={savingMeta}
            className="w-full rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 py-2.5 text-sm font-bold text-slate-950"
          >
            {savingMeta ? "Saving..." : "Save Settings"}
          </button>
        </form>

        {/* App Update & Reset Defaults */}
        <div className="mt-5 grid grid-cols-2 gap-2">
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
              isDark ? "border-slate-800 bg-slate-900 text-cyan-300" : "border-slate-200 bg-slate-100 text-cyan-700"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh App
          </button>

          <button
            type="button"
            onClick={async () => {
              setMembers(DEFAULT_MEMBERS);
              await onSaveMeta({
                ...meta,
                members: DEFAULT_MEMBERS,
                packageTiers: DEFAULT_PACKAGE_TIERS
              });
              onClose();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-semibold transition active:scale-95 ${
              isDark ? "border-slate-800 bg-slate-900 text-amber-300" : "border-slate-200 bg-slate-100 text-amber-700"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
          </button>
        </div>

        {/* Spark Quota Telemetry */}
        <div className={`mt-3 rounded-xl border p-3 text-[11px] ${isDark ? "border-slate-800 bg-slate-900/40 text-slate-400" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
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
