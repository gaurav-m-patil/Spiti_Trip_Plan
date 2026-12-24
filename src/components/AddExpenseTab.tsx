import { useEffect, useMemo, useState } from "react";
import { CalendarClock, Check, Lock, MapPin, Minus, Plus, Sparkles, X } from "lucide-react";
import {
  CATEGORIES,
  QUICK_FILL_CHIPS,
  SPITI_LOCATIONS
} from "../lib/constants";
import { formatINR, toPaise } from "../lib/currency";
import { computeEqualSplits, computeShareSplits } from "../lib/settlement";
import type {
  ExpenseCategory,
  ExpenseDoc,
  Member,
  PaymentMode,
  SpitiLocation,
  SplitMode
} from "../types/trip";
import { CategoryIcon } from "./CategoryIcon";

interface AddExpenseTabProps {
  members: Member[];
  currentUserId: string;
  kittyRemainingPaise: number;
  editingExpense: ExpenseDoc | null;
  repeatingExpense?: ExpenseDoc | null;
  canEdit: boolean;
  isDark: boolean;
  onSave: (expense: Omit<ExpenseDoc, "id" | "docType" | "createdAt" | "updatedAt">, editId?: string) => Promise<void>;
  onCancelEdit: () => void;
  onClearRepeat?: () => void;
}

function todayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function defaultLocationForToday(): SpitiLocation {
  const d = todayStr();
  if (d === "2027-02-06") return "Delhi";
  if (d === "2027-02-07") return "Rampur";
  if (d === "2027-02-08") return "Tabo";
  if (d >= "2027-02-09" && d <= "2027-02-11") return "Kaza";
  if (d === "2027-02-12") return "Kalpa";
  if (d === "2027-02-13") return "Shimla";
  if (d === "2027-02-14") return "Delhi";
  return "Kaza";
}

export function AddExpenseTab({
  members,
  currentUserId,
  kittyRemainingPaise: _kittyRemainingPaise,
  editingExpense,
  repeatingExpense,
  canEdit,
  isDark,
  onSave,
  onCancelEdit,
  onClearRepeat
}: AddExpenseTabProps) {
  const [amountInput, setAmountInput] = useState("");
  const [title, setTitle] = useState("");
  const [paidBy, setPaidBy] = useState<string>(currentUserId);
  const [splitMode, setSplitMode] = useState<SplitMode>("equal");
  const [equalMembers, setEqualMembers] = useState<string[]>(members.map((m) => m.id));
  const [exactInputs, setExactInputs] = useState<Record<string, string>>({});
  const [shares, setShares] = useState<Record<string, number>>(() =>
    Object.fromEntries(members.map((m) => [m.id, 1]))
  );
  const [category, setCategory] = useState<ExpenseCategory>("Food & Cafes");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("Cash");
  const [location, setLocation] = useState<SpitiLocation>(defaultLocationForToday);
  const [note, setNote] = useState("");
  const [date, setDate] = useState<string>(todayStr);
  const [saving, setSaving] = useState(false);
  const [lockedNotice, setLockedNotice] = useState(false);

  // Sync default payer and dynamic member lists when members change
  useEffect(() => {
    if (!editingExpense) {
      setPaidBy(currentUserId);
      setEqualMembers((prev) => {
        const valid = prev.filter((id) => members.some((m) => m.id === id));
        const newIds = members.filter((m) => !prev.includes(m.id)).map((m) => m.id);
        return valid.length > 0 ? [...valid, ...newIds] : members.map((m) => m.id);
      });
      setShares((prev) => {
        const next: Record<string, number> = {};
        for (const m of members) next[m.id] = prev[m.id] ?? 1;
        return next;
      });
    }
  }, [currentUserId, editingExpense, members]);

  // Populate form when editing an expense
  useEffect(() => {
    if (!editingExpense) return;
    setAmountInput(String(editingExpense.amountPaise / 100));
    setTitle(editingExpense.title);
    setPaidBy(editingExpense.paidBy);
    setSplitMode(editingExpense.splitMode);
    setCategory(editingExpense.category);
    setPaymentMode(editingExpense.paymentMode);
    setLocation(editingExpense.location);
    setNote(editingExpense.note ?? "");
    setDate(editingExpense.date);

    if (editingExpense.splitMode === "equal") {
      setEqualMembers(Object.keys(editingExpense.splits));
    } else if (editingExpense.splitMode === "exact") {
      const next: Record<string, string> = {};
      for (const m of members) {
        const p = editingExpense.splits[m.id] ?? 0;
        next[m.id] = p > 0 ? String(p / 100) : "";
      }
      setExactInputs(next);
    } else if (editingExpense.splitMode === "shares") {
      setShares(
        editingExpense.shares ??
          Object.fromEntries(members.map((m) => [m.id, editingExpense.splits[m.id] ? 1 : 0]))
      );
    }
  }, [editingExpense, members]);

  // Populate form when repeating an existing expense as a brand-new entry
  useEffect(() => {
    if (!repeatingExpense || editingExpense) return;
    setAmountInput(String(repeatingExpense.amountPaise / 100));
    setTitle(repeatingExpense.title);
    setPaidBy(currentUserId);
    setSplitMode(repeatingExpense.splitMode);
    setCategory(repeatingExpense.category);
    setPaymentMode(repeatingExpense.paymentMode);
    setLocation(repeatingExpense.location);
    setDate(todayStr());

    if (repeatingExpense.splitMode === "equal") {
      setEqualMembers(Object.keys(repeatingExpense.splits));
    } else if (repeatingExpense.splitMode === "exact") {
      const next: Record<string, string> = {};
      for (const m of members) {
        const p = repeatingExpense.splits[m.id] ?? 0;
        next[m.id] = p > 0 ? String(p / 100) : "";
      }
      setExactInputs(next);
    } else if (repeatingExpense.splitMode === "shares") {
      setShares(
        repeatingExpense.shares ??
          Object.fromEntries(members.map((m) => [m.id, repeatingExpense.splits[m.id] ? 1 : 0]))
      );
    }
    onClearRepeat?.();
  }, [repeatingExpense, editingExpense, currentUserId, members, onClearRepeat]);

  const amountPaise = useMemo(() => {
    const val = parseFloat(amountInput);
    return Number.isFinite(val) && val > 0 ? toPaise(val) : 0;
  }, [amountInput]);

  const resolvedSplits = useMemo(() => {
    if (amountPaise <= 0) return {};
    if (splitMode === "equal") {
      return computeEqualSplits(amountPaise, equalMembers);
    }
    if (splitMode === "exact") {
      const out: Record<string, number> = {};
      for (const m of members) {
        const v = parseFloat(exactInputs[m.id] || "0");
        if (Number.isFinite(v) && v > 0) {
          out[m.id] = toPaise(v);
        }
      }
      return out;
    }
    if (splitMode === "shares") {
      return computeShareSplits(amountPaise, shares);
    }
    // personal
    const owner = paidBy === "kitty" ? currentUserId : paidBy;
    return { [owner]: amountPaise };
  }, [amountPaise, splitMode, equalMembers, exactInputs, shares, members, paidBy, currentUserId]);

  const exactSumPaise = useMemo(
    () => Object.values(resolvedSplits).reduce((a, b) => a + b, 0),
    [resolvedSplits]
  );

  const exactRemainingPaise = amountPaise - exactSumPaise;

  const isValid = useMemo(() => {
    if (amountPaise <= 0) return false;
    if (!title.trim()) return false;
    if (splitMode === "equal" && equalMembers.length === 0) return false;
    if (splitMode === "exact" && exactRemainingPaise !== 0) return false;
    if (splitMode === "shares" && Object.values(shares).every((v) => v <= 0)) return false;
    return true;
  }, [amountPaise, title, splitMode, equalMembers.length, exactRemainingPaise, shares]);

  function resetForm() {
    setAmountInput("");
    setTitle("");
    setPaidBy(currentUserId);
    setSplitMode("equal");
    setEqualMembers(members.map((m) => m.id));
    setExactInputs({});
    setShares(Object.fromEntries(members.map((m) => [m.id, 1])));
    setNote("");
    setDate(todayStr());
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) {
      setLockedNotice(true);
      setTimeout(() => setLockedNotice(false), 4000);
      return;
    }
    if (!isValid || saving) return;
    setSaving(true);
    try {
      await onSave(
        {
          title: title.trim(),
          amountPaise,
          paidBy,
          loggedBy: currentUserId,
          splitMode,
          splits: resolvedSplits,
          ...(splitMode === "shares" ? { shares } : {}),
          category,
          paymentMode,
          location,
          ...(note.trim() ? { note: note.trim() } : {}),
          date,
          timestamp: editingExpense?.timestamp ?? new Date().toISOString()
        },
        editingExpense?.id
      );
      if (!editingExpense) {
        resetForm();
      }
    } finally {
      setSaving(false);
    }
  }

  function toggleEqualMember(id: string) {
    setEqualMembers((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
    : "border-slate-200 bg-white shadow-sm";

  return (
    <form onSubmit={handleSubmit} className="space-y-3 pb-2">
      {editingExpense && (
        <div className="flex items-center justify-between rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-700 dark:text-cyan-300">
          <span className="truncate font-semibold">Editing: {editingExpense.title}</span>
          <button
            type="button"
            onClick={() => {
              onCancelEdit();
              resetForm();
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-slate-900/10 px-2 py-0.5 text-slate-700 hover:bg-slate-900/20 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <X className="h-3 w-3" /> Cancel
          </button>
        </div>
      )}

      {/* Amount + Date + Payment Mode + Description Hero Card */}
      <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 flex-1 items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-400 dark:text-cyan-400">₹</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="0"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className={`w-full min-w-0 bg-transparent text-3xl font-extrabold tracking-tight tabular-nums outline-none placeholder:text-slate-400 dark:placeholder:text-slate-600 ${
                isDark ? "text-white" : "text-slate-900"
              }`}
            />
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <input
              type="date"
              aria-label="Expense date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`w-[104px] rounded-xl border px-1.5 py-1 text-[10px] font-semibold outline-none ${
                isDark
                  ? "border-slate-800 bg-slate-950/70 text-slate-200"
                  : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            />
            <div className={`flex gap-0.5 rounded-xl p-0.5 ${isDark ? "bg-slate-950" : "bg-slate-100"}`}>
              {(["Cash", "UPI", "Card"] as const).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setPaymentMode(pm)}
                  className={`rounded-lg px-1.5 py-1 text-[10px] font-semibold transition active:scale-95 ${
                    paymentMode === pm
                      ? "bg-slate-900 text-white dark:bg-emerald-500/20 dark:text-emerald-300 shadow-sm"
                      : isDark
                      ? "text-slate-400 hover:text-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Smart Quick-Fill Chips */}
        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {QUICK_FILL_CHIPS.map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => {
                setTitle(chip.label);
                setCategory(chip.category);
                if (chip.defaultAmount && !amountInput) {
                  setAmountInput(String(chip.defaultAmount));
                }
              }}
              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition active:scale-95 ${
                title === chip.label
                  ? "border-slate-900 bg-slate-900 text-white dark:border-cyan-400 dark:bg-cyan-500/20 dark:text-cyan-300"
                  : isDark
                  ? "border-slate-700/80 bg-slate-800/70 text-slate-300 hover:border-slate-600"
                  : "border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300"
              }`}
            >
              <Sparkles className={`h-2.5 w-2.5 ${title === chip.label ? "text-amber-300 dark:text-cyan-400" : "text-teal-700 dark:text-cyan-400"}`} />
              {chip.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          placeholder="Description / Note (e.g. Kaza Maggi & Chai)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={`mt-2.5 w-full rounded-xl border px-3 py-2.5 text-sm outline-none transition ${
            isDark
              ? "border-slate-800 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500"
              : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-500"
          }`}
        />
      </div>

      {/* Paid By (Balanced 3x2 Grid, Full First Names) */}
      <div className={`rounded-2xl border p-3 ${cardBg}`}>
        <div className="mb-2 flex items-center justify-between">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Paid By
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {members.map((m) => {
            const active = paidBy === m.id;
            const firstName = m.name.split(" ")[0];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaidBy(m.id)}
                className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-semibold transition active:scale-95 ${
                  active
                    ? isDark
                      ? "border-cyan-400 bg-cyan-500/20 text-white"
                      : "border-slate-900 bg-slate-100 text-slate-950"
                    : isDark
                    ? "border-slate-800 bg-slate-950/50 text-slate-300"
                    : "border-slate-200 bg-white text-slate-700"
                }`}
              >
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-slate-950"
                  style={{ backgroundColor: m.color }}
                >
                  {m.initials}
                </span>
                <span className="truncate">{firstName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Split Mode */}
      <div className={`rounded-2xl border p-3 ${cardBg}`}>
        <div className="mb-2 flex items-center justify-between">
          <span className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Split Mode
          </span>
          {splitMode === "exact" && amountPaise > 0 && (
            <span
              className={`text-[11px] font-semibold tabular-nums ${
                exactRemainingPaise === 0 ? "text-emerald-500 dark:text-emerald-400" : "text-amber-500 dark:text-amber-400"
              }`}
            >
              {exactRemainingPaise === 0
                ? "Balanced ✓"
                : `Remaining: ${formatINR(exactRemainingPaise)}`}
            </span>
          )}
        </div>

        <div className={`grid grid-cols-4 gap-1 rounded-xl p-0.5 ${isDark ? "bg-slate-950" : "bg-slate-100"}`}>
          {(
            [
              { id: "equal", label: "Equal" },
              { id: "exact", label: "Exact ₹" },
              { id: "shares", label: "Shares" },
              { id: "personal", label: "Personal" }
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setSplitMode(mode.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                splitMode === mode.id
                  ? "bg-slate-900 text-white dark:bg-cyan-500 dark:text-slate-950 shadow-sm"
                  : isDark
                  ? "text-slate-400 hover:text-slate-200"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {splitMode === "equal" && (
          <div className="mt-2 space-y-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className={`text-[10px] font-semibold ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Quick Split ({equalMembers.length}/{members.length}):
              </span>
              <div className="flex gap-1">
                {[
                  {
                    label: "All",
                    ids: members.map((m) => m.id)
                  },
                  {
                    label: "Boys (3)",
                    ids: members.filter((m) => ["m1", "m5", "m6"].includes(m.id)).map((m) => m.id)
                  },
                  {
                    label: "Girls (3)",
                    ids: members.filter((m) => ["m2", "m3", "m4"].includes(m.id)).map((m) => m.id)
                  }
                ]
                  .filter((p) => p.ids.length > 0)
                  .map((preset) => {
                    const isPresetActive =
                      preset.ids.length === equalMembers.length &&
                      preset.ids.every((id) => equalMembers.includes(id));
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setEqualMembers(preset.ids)}
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold transition active:scale-95 ${
                          isPresetActive
                            ? "border-cyan-500 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                            : isDark
                            ? "border-slate-800 bg-slate-950/60 text-slate-400"
                            : "border-slate-200 bg-slate-50 text-slate-600"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {members.map((m) => {
              const included = equalMembers.includes(m.id);
              const share = resolvedSplits[m.id] ?? 0;
              const firstName = m.name.split(" ")[0];
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleEqualMember(m.id)}
                  className={`flex items-center justify-between rounded-xl border px-2 py-2 text-xs transition active:scale-95 ${
                    included
                      ? "border-slate-900 bg-slate-50 text-slate-900 dark:border-cyan-500/50 dark:bg-cyan-500/10 dark:text-slate-100"
                      : isDark
                      ? "border-slate-800 bg-slate-950/40 text-slate-400 opacity-50"
                      : "border-slate-200 bg-slate-50 text-slate-500 opacity-50"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        included
                          ? "border-slate-900 bg-slate-900 text-white dark:border-cyan-400 dark:bg-cyan-400 dark:text-slate-950"
                          : "border-slate-400 dark:border-slate-600"
                      }`}
                    >
                      {included && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="truncate font-medium">{firstName}</span>
                  </div>
                  {amountPaise > 0 && included && (
                    <span className="ml-0.5 shrink-0 text-[10px] font-semibold tabular-nums text-teal-700 dark:text-cyan-300">
                      {formatINR(share)}
                    </span>
                  )}
                </button>
              );
            })}
            </div>
          </div>
        )}

        {splitMode === "exact" && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {members.map((m) => (
              <div
                key={m.id}
                className={`flex items-center justify-between rounded-xl border px-2.5 py-1 ${
                  isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
                }`}
              >
                <span className="truncate text-xs font-medium">{m.name.split(" ")[0]}</span>
                <div className="flex items-center gap-0.5">
                  <span className="text-xs text-slate-400">₹</span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    value={exactInputs[m.id] ?? ""}
                    onChange={(e) =>
                      setExactInputs((prev) => ({ ...prev, [m.id]: e.target.value }))
                    }
                    className="w-16 bg-transparent text-right text-xs font-semibold tabular-nums outline-none"
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {splitMode === "shares" && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            {members.map((m) => {
              const weight = shares[m.id] ?? 0;
              const sharePaise = resolvedSplits[m.id] ?? 0;
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between rounded-xl border px-2 py-1 ${
                    isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[11px] font-semibold">{m.name.split(" ")[0]}</div>
                    {amountPaise > 0 && (
                      <div className="text-[10px] tabular-nums text-cyan-600 dark:text-cyan-400">
                        {formatINR(sharePaise)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setShares((prev) => ({ ...prev, [m.id]: Math.max(0, (prev[m.id] ?? 0) - 1) }))
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-[11px] font-bold tabular-nums">{weight}x</span>
                    <button
                      type="button"
                      onClick={() =>
                        setShares((prev) => ({ ...prev, [m.id]: (prev[m.id] ?? 0) + 1 }))
                      }
                      className="flex h-6 w-6 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {splitMode === "personal" && (
          <p className={`mt-2 text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Tracked in personal stats only — does not affect group split balances.
          </p>
        )}
      </div>

      {/* Smart Category Icon Dock + Location Pill (Zero Repetitive Grids) */}
      <div className={`rounded-2xl border p-3 ${cardBg}`}>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`text-[11px] font-semibold uppercase tracking-wider ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Category:
            </span>
            <span className={`truncate text-xs font-bold ${isDark ? "text-cyan-300" : "text-teal-700"}`}>
              {category}
            </span>
          </div>

          <label
            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
              isDark
                ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300"
                : "border-teal-600/30 bg-teal-50 text-teal-800"
            }`}
          >
            <MapPin className="h-3 w-3 shrink-0" />
            <select
              aria-label="Trip location"
              value={location}
              onChange={(e) => setLocation(e.target.value as SpitiLocation)}
              className="cursor-pointer bg-transparent pr-1 text-[11px] font-semibold outline-none"
            >
              {SPITI_LOCATIONS.map((loc) => (
                <option key={loc} value={loc} className={isDark ? "bg-slate-900 text-slate-100" : "bg-white text-slate-900"}>
                  {loc}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-8 gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                title={cat.id}
                aria-label={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`flex h-10 items-center justify-center rounded-xl border transition active:scale-95 ${
                  active
                    ? `${cat.bgClass} ${cat.textClass} ring-1 ring-current`
                    : isDark
                    ? "border-slate-800 bg-slate-950/50 text-slate-400 hover:text-slate-200"
                    : "border-slate-200 bg-slate-50 text-slate-500 hover:text-slate-900"
                }`}
              >
                <CategoryIcon category={cat.id} className="h-4 w-4" />
              </button>
            );
          })}
        </div>
      </div>

      {lockedNotice && (
        <div className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold ${isDark ? "border-amber-500/40 bg-amber-500/15 text-amber-200" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
          <CalendarClock className="h-4 w-4 shrink-0 text-amber-500" />
          <span>Entries can be logged from 5 Feb 2027 (Admin: Gaurav)</span>
        </div>
      )}

      {/* Submit CTA */}
      <button
        type="submit"
        disabled={canEdit ? !isValid || saving : false}
        className={`w-full rounded-2xl py-3.5 text-sm font-bold transition active:scale-[0.99] ${
          !canEdit
            ? isDark
              ? "border border-slate-700 bg-slate-800/80 text-slate-400"
              : "border border-slate-300 bg-slate-200 text-slate-600"
            : isDark
            ? "bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 shadow-lg shadow-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            : "bg-slate-900 text-white shadow-sm hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
        }`}
      >
        {!canEdit ? (
          <span className="inline-flex items-center justify-center gap-1.5">
            <Lock className="h-4 w-4" /> Save Locked Until 5 Feb 2027
          </span>
        ) : saving ? (
          "Saving..."
        ) : editingExpense ? (
          "Update Expense"
        ) : amountPaise > 0 ? (
          `Save Expense • ${formatINR(amountPaise)}`
        ) : (
          "Enter Amount & Title to Save"
        )}
      </button>
    </form>
  );
}
