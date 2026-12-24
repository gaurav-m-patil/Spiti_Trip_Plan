import { useEffect, useMemo, useState } from "react";
import { CloudOff, Edit3, Filter, MapPin, RotateCcw, Search, Trash2, X } from "lucide-react";
import { canModifyExpense } from "../lib/access";
import { CATEGORIES, CATEGORY_MAP, SPITI_LOCATIONS } from "../lib/constants";
import { formatINR } from "../lib/currency";
import type { ExpenseCategory, ExpenseDoc, Member, PaymentMode, SpitiLocation, SplitMode } from "../types/trip";
import { CategoryIcon } from "./CategoryIcon";

interface LedgerTabProps {
  members: Member[];
  currentUser: Member;
  expenses: ExpenseDoc[];
  initialPayerFilter?: string;
  canEdit: boolean;
  isDark: boolean;
  onEdit: (expense: ExpenseDoc) => void;
  onRepeat?: (expense: ExpenseDoc) => void;
  onDelete: (expense: ExpenseDoc) => Promise<void>;
}

export function LedgerTab({
  members,
  currentUser,
  expenses,
  initialPayerFilter = "all",
  canEdit,
  isDark,
  onEdit,
  onRepeat,
  onDelete
}: LedgerTabProps) {
  const [search, setSearch] = useState("");
  const [showFilters, setShowFilters] = useState(initialPayerFilter !== "all");
  const [filterPayer, setFilterPayer] = useState<string>(initialPayerFilter);

  useEffect(() => {
    if (initialPayerFilter && initialPayerFilter !== "all") {
      setFilterPayer(initialPayerFilter);
      setShowFilters(true);
    }
  }, [initialPayerFilter]);
  const [filterCategory, setFilterCategory] = useState<ExpenseCategory | "all">("all");
  const [filterPayment, setFilterPayment] = useState<PaymentMode | "all">("all");
  const [filterSplit, setFilterSplit] = useState<SplitMode | "all">("all");
  const [filterLocation, setFilterLocation] = useState<SpitiLocation | "all">("all");
  const [confirmDelete, setConfirmDelete] = useState<ExpenseDoc | null>(null);

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const activeFilterCount =
    (filterPayer !== "all" ? 1 : 0) +
    (filterCategory !== "all" ? 1 : 0) +
    (filterPayment !== "all" ? 1 : 0) +
    (filterSplit !== "all" ? 1 : 0) +
    (filterLocation !== "all" ? 1 : 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((exp) => {
      // Personal expenses are strictly private to the owner
      if (
        exp.splitMode === "personal" &&
        exp.loggedBy !== currentUser.id &&
        exp.paidBy !== currentUser.id
      ) {
        return false;
      }
      if (filterPayer !== "all" && exp.paidBy !== filterPayer) return false;
      if (filterCategory !== "all" && exp.category !== filterCategory) return false;
      if (filterPayment !== "all" && exp.paymentMode !== filterPayment) return false;
      if (filterSplit !== "all" && exp.splitMode !== filterSplit) return false;
      if (filterLocation !== "all" && exp.location !== filterLocation) return false;
      if (q) {
        const payerName = exp.paidBy === "kitty" ? "kitty" : (memberMap.get(exp.paidBy)?.name ?? "");
        const hay = `${exp.title} ${exp.note ?? ""} ${exp.category} ${exp.location} ${payerName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, currentUser.id, search, filterPayer, filterCategory, filterPayment, filterSplit, filterLocation, memberMap]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, ExpenseDoc[]>();
    for (const exp of filtered) {
      const list = groups.get(exp.date) ?? [];
      list.push(exp);
      groups.set(exp.date, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  function clearFilters() {
    setFilterPayer("all");
    setFilterCategory("all");
    setFilterPayment("all");
    setFilterSplit("all");
    setFilterLocation("all");
  }

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
    : "border-slate-200 bg-white shadow-sm";

  return (
    <div className="space-y-3 pb-4">
      {/* Search + Filter Bar */}
      <div className="flex items-center gap-2">
        <div
          className={`flex flex-1 items-center gap-2 rounded-xl border px-3 py-2 ${
            isDark ? "border-slate-800 bg-slate-900/80" : "border-slate-200 bg-white"
          }`}
        >
          <Search className="h-4 w-4 text-slate-400" />
          <input
            type="text"
            placeholder="Search chai, Kaza, homestay..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-transparent text-xs outline-none placeholder:text-slate-500"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} className="text-slate-400">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            showFilters || activeFilterCount > 0
              ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
              : isDark
              ? "border-slate-800 bg-slate-900/80 text-slate-300"
              : "border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          <span>Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}</span>
        </button>
      </div>

      {/* Multi-Filter Drawer */}
      {showFilters && (
        <div className={`space-y-2.5 rounded-2xl border p-3.5 text-xs ${cardBg}`}>
          <div className="flex items-center justify-between">
            <span className="font-bold">Filters</span>
            {activeFilterCount > 0 && (
              <button type="button" onClick={clearFilters} className="text-cyan-400 hover:underline">
                Reset all
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <select
              value={filterPayer}
              onChange={(e) => setFilterPayer(e.target.value)}
              className={`rounded-lg border px-2 py-1.5 outline-none ${
                isDark ? "border-slate-800 bg-slate-950 text-slate-200" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="all">All Payers</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>

            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value as ExpenseCategory | "all")}
              className={`rounded-lg border px-2 py-1.5 outline-none ${
                isDark ? "border-slate-800 bg-slate-950 text-slate-200" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.id}</option>
              ))}
            </select>

            <select
              value={filterPayment}
              onChange={(e) => setFilterPayment(e.target.value as PaymentMode | "all")}
              className={`rounded-lg border px-2 py-1.5 outline-none ${
                isDark ? "border-slate-800 bg-slate-950 text-slate-200" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="all">All Modes</option>
              <option value="Cash">Cash</option>
              <option value="UPI">UPI</option>
              <option value="Card">Card</option>
            </select>

            <select
              value={filterSplit}
              onChange={(e) => setFilterSplit(e.target.value as SplitMode | "all")}
              className={`rounded-lg border px-2 py-1.5 outline-none ${
                isDark ? "border-slate-800 bg-slate-950 text-slate-200" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="all">All Splits</option>
              <option value="equal">Equal</option>
              <option value="exact">Exact ₹</option>
              <option value="shares">Shares</option>
              <option value="personal">Personal</option>
            </select>

            <select
              value={filterLocation}
              onChange={(e) => setFilterLocation(e.target.value as SpitiLocation | "all")}
              className={`rounded-lg border px-2 py-1.5 outline-none ${
                isDark ? "border-slate-800 bg-slate-950 text-slate-200" : "border-slate-200 bg-slate-50"
              }`}
            >
              <option value="all">All Locations</option>
              {SPITI_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>{loc}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Chronological Feed */}
      {groupedByDate.length === 0 ? (
        <div className={`rounded-2xl border p-8 text-center text-xs ${cardBg} ${isDark ? "text-slate-400" : "text-slate-500"}`}>
          No expenses found. Tap <strong>Add</strong> below to log your first Spiti expense!
        </div>
      ) : (
        groupedByDate.map(([dateStr, items]) => {
          const dayTotal = items.reduce((s, e) => s + e.amountPaise, 0);
          return (
            <div key={dateStr} className="space-y-2">
              <div className="flex items-center justify-between px-1 pt-1">
                <span className={`text-xs font-bold ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                  {dateStr}
                </span>
                <span className="text-xs font-semibold tabular-nums text-teal-700 dark:text-cyan-400">
                  {formatINR(dayTotal)}
                </span>
              </div>

              {items.map((exp) => {
                const cat = CATEGORY_MAP.get(exp.category);
                const payerName =
                  exp.paidBy === "kitty"
                    ? "Common Kitty"
                    : memberMap.get(exp.paidBy)?.name ?? exp.paidBy;
                const splitCount = Object.keys(exp.splits ?? {}).length;

                return (
                  <div key={exp.id} className={`rounded-2xl border p-2.5 transition ${cardBg}`}>
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                            cat?.bgClass ?? "bg-slate-800 border-slate-700"
                          } ${cat?.textClass ?? "text-slate-300"}`}
                        >
                          <CategoryIcon category={exp.category} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h4 className="truncate text-sm font-bold">{exp.title}</h4>
                            {exp.pendingSync && (
                              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                                <CloudOff className="h-2.5 w-2.5" /> Offline
                              </span>
                            )}
                          </div>
                          <div className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                            <span>
                              Paid by <strong className={isDark ? "text-slate-200" : "text-slate-800"}>{payerName}</strong>
                            </span>
                            <span>•</span>
                            <span className="capitalize">
                              {exp.splitMode === "personal" ? "Personal" : `${exp.splitMode} (${splitCount})`}
                            </span>
                            <span>•</span>
                            <span>{exp.paymentMode}</span>
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-2.5 w-2.5" /> {exp.location}
                            </span>
                          </div>
                          {exp.note && (
                            <p className={`mt-1 truncate text-[11px] italic ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                              {exp.note}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-base font-extrabold tabular-nums">
                          {formatINR(exp.amountPaise)}
                        </div>
                        {canEdit && (
                          <div className="mt-1 flex items-center justify-end gap-2">
                            {onRepeat && (
                              <button
                                type="button"
                                onClick={() => onRepeat(exp)}
                                title="Repeat expense"
                                aria-label="Repeat expense"
                                className="text-slate-400 hover:text-emerald-400"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {canModifyExpense(exp, currentUser) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEdit(exp)}
                                  aria-label="Edit expense"
                                  className="text-slate-400 hover:text-cyan-400"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDelete(exp)}
                                  aria-label="Delete expense"
                                  className="text-slate-400 hover:text-rose-400"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })
      )}

      {/* Confirm Delete Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setConfirmDelete(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <h3 className="text-base font-bold">Delete Expense?</h3>
            <p className={`mt-1 text-xs ${isDark ? "text-slate-400" : "text-slate-600"}`}>
              Remove <strong>{confirmDelete.title}</strong> ({formatINR(confirmDelete.amountPaise)})? You can undo right after.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className={`flex-1 rounded-xl border py-2 text-xs font-semibold ${
                  isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-100"
                }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = confirmDelete;
                  setConfirmDelete(null);
                  await onDelete(target);
                }}
                className="flex-1 rounded-xl bg-rose-500 py-2 text-xs font-bold text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
