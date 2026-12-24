import { useEffect, useState } from "react";
import { BarChart3, Receipt } from "lucide-react";
import type { ExpenseDoc, Member, MemberBalance } from "../types/trip";
import { InsightsTab } from "./InsightsTab";
import { LedgerTab } from "./LedgerTab";

interface ActivityTabProps {
  members: Member[];
  currentUser: Member;
  expenses: ExpenseDoc[];
  balances: MemberBalance[];
  totalGroupSpendPaise: number;
  poolTotalPaise: number;
  budgetPaise: number;
  initialPayerFilter?: string;
  canEdit: boolean;
  isDark: boolean;
  onEditExpense: (exp: ExpenseDoc) => void;
  onRepeatExpense: (exp: ExpenseDoc) => void;
  onDeleteExpense: (exp: ExpenseDoc) => Promise<void>;
}

export function ActivityTab({
  members,
  currentUser,
  expenses,
  balances,
  totalGroupSpendPaise,
  poolTotalPaise,
  budgetPaise,
  initialPayerFilter = "all",
  canEdit,
  isDark,
  onEditExpense,
  onRepeatExpense,
  onDeleteExpense
}: ActivityTabProps) {
  const [view, setView] = useState<"ledger" | "insights">("ledger");

  useEffect(() => {
    if (initialPayerFilter !== "all") {
      setView("ledger");
    }
  }, [initialPayerFilter]);

  return (
    <div className="space-y-3 pb-4">
      {/* Unified Activity Switcher: Ledger vs Insights */}
      <div
        className={`grid grid-cols-2 gap-1 rounded-2xl border p-1 ${
          isDark ? "border-slate-800/80 bg-slate-900/70" : "border-slate-200 bg-slate-100"
        }`}
      >
        <button
          type="button"
          onClick={() => setView("ledger")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            view === "ledger"
              ? isDark
                ? "bg-cyan-500/20 text-cyan-300 shadow-sm"
                : "bg-white text-slate-900 shadow-sm"
              : isDark
              ? "text-slate-400 hover:text-slate-200"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <Receipt className="h-3.5 w-3.5" />
          Ledger ({expenses.length})
        </button>
        <button
          type="button"
          onClick={() => setView("insights")}
          className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
            view === "insights"
              ? isDark
                ? "bg-cyan-500/20 text-cyan-300 shadow-sm"
                : "bg-white text-slate-900 shadow-sm"
              : isDark
              ? "text-slate-400 hover:text-slate-200"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          Insights & Export
        </button>
      </div>

      {view === "ledger" ? (
        <LedgerTab
          members={members}
          currentUser={currentUser}
          expenses={expenses}
          initialPayerFilter={initialPayerFilter}
          canEdit={canEdit}
          isDark={isDark}
          onEdit={onEditExpense}
          onRepeat={onRepeatExpense}
          onDelete={onDeleteExpense}
        />
      ) : (
        <InsightsTab
          members={members}
          expenses={expenses}
          balances={balances}
          totalGroupSpendPaise={totalGroupSpendPaise}
          poolTotalPaise={poolTotalPaise}
          budgetPaise={budgetPaise}
          isDark={isDark}
        />
      )}
    </div>
  );
}
