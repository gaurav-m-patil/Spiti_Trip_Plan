import { useMemo, useState } from "react";
import { Award, Copy, Download } from "lucide-react";
import { CATEGORY_MAP } from "../lib/constants";
import { formatINR } from "../lib/currency";
import type { ExpenseCategory, ExpenseDoc, Member, MemberBalance } from "../types/trip";

interface InsightsTabProps {
  members: Member[];
  expenses: ExpenseDoc[];
  balances: MemberBalance[];
  totalGroupSpendPaise: number;
  poolTotalPaise: number;
  budgetPaise: number;
  isDark: boolean;
}

export function InsightsTab({
  members,
  expenses,
  balances,
  totalGroupSpendPaise,
  poolTotalPaise,
  budgetPaise,
  isDark
}: InsightsTabProps) {
  const [copiedReport, setCopiedReport] = useState(false);
  const [activeChart, setActiveChart] = useState<"category" | "members" | "timeline" | "modes">("category");

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);

  const analytics = useMemo(() => {
    const groupExpenses = expenses.filter((e) => e.splitMode !== "personal");
    const catTotals = new Map<ExpenseCategory, number>();
    const dayTotals = new Map<string, number>();
    const paymentTotals = { Cash: 0, UPI: 0, Card: 0 };

    let biggestExpense: ExpenseDoc | null = null;

    for (const exp of groupExpenses) {
      catTotals.set(exp.category, (catTotals.get(exp.category) ?? 0) + exp.amountPaise);
      dayTotals.set(exp.date, (dayTotals.get(exp.date) ?? 0) + exp.amountPaise);
      paymentTotals[exp.paymentMode] += exp.amountPaise;

      if (!biggestExpense || exp.amountPaise > biggestExpense.amountPaise) {
        biggestExpense = exp;
      }
    }

    const categories = Array.from(catTotals.entries())
      .map(([category, amountPaise]) => ({
        category,
        amountPaise,
        pct: totalGroupSpendPaise > 0 ? (amountPaise / totalGroupSpendPaise) * 100 : 0,
        color: CATEGORY_MAP.get(category)?.color ?? "#94a3b8"
      }))
      .sort((a, b) => b.amountPaise - a.amountPaise);

    const days = Array.from(dayTotals.entries())
      .map(([date, amountPaise]) => ({ date, amountPaise }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const maxDayPaise = days.reduce((m, d) => Math.max(m, d.amountPaise), 0);
    const avgPerDayPaise = days.length > 0 ? Math.round(totalGroupSpendPaise / days.length) : 0;
    const mostExpensiveDay = days.reduce<{ date: string; amountPaise: number } | null>(
      (best, cur) => (!best || cur.amountPaise > best.amountPaise ? cur : best),
      null
    );

    const topSpender = balances.reduce<MemberBalance | null>(
      (best, cur) => (!best || cur.totalPaidPaise > best.totalPaidPaise ? cur : best),
      null
    );

    const maxMemberBarPaise = balances.reduce(
      (m, b) => Math.max(m, b.totalPaidPaise, b.fairSharePaise),
      1
    );

    return {
      categories,
      days,
      maxDayPaise,
      avgPerDayPaise,
      mostExpensiveDay,
      biggestExpense,
      topSpender,
      paymentTotals,
      maxMemberBarPaise
    };
  }, [expenses, balances, totalGroupSpendPaise]);

  const budgetPct = budgetPaise > 0 ? Math.min(100, (totalGroupSpendPaise / budgetPaise) * 100) : 0;
  const overBudget = budgetPaise > 0 && totalGroupSpendPaise > budgetPaise;
  const perPersonAvg = members.length > 0 ? Math.round(totalGroupSpendPaise / members.length) : 0;

  // Build SVG Donut segments
  const donutSegments = useMemo(() => {
    const r = 42;
    const circumference = 2 * Math.PI * r;
    let offset = 0;
    return analytics.categories.map((c) => {
      const dash = (c.pct / 100) * circumference;
      const seg = { ...c, dash, offset, circumference };
      offset += dash;
      return seg;
    });
  }, [analytics.categories]);

  function exportCsv() {
    const headers = ["Date", "Title", "Category", "Amount(INR)", "PaidBy", "SplitMode", "PaymentMode", "Location"];
    const rows = expenses.map((e) => [
      e.date,
      `"${e.title.replace(/"/g, '""')}"`,
      `"${e.category}"`,
      (e.amountPaise / 100).toFixed(2),
      e.paidBy === "kitty" ? "Common Kitty" : (memberMap.get(e.paidBy)?.name ?? e.paidBy),
      e.splitMode,
      e.paymentMode,
      e.location
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `spiti-expenses-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function copyFullReport() {
    const lines = [
      "*❄️ Spiti Trip — Full Expense Report*",
      `Total Group Spend: ${formatINR(totalGroupSpendPaise)}`,
      `Per-Person Share: ${formatINR(perPersonAvg)}`,
      `Daily Burn Rate: ${formatINR(analytics.avgPerDayPaise)}/day`,
      "",
      "*By Category:*"
    ];
    for (const c of analytics.categories) {
      lines.push(`• ${c.category}: ${formatINR(c.amountPaise)} (${c.pct.toFixed(1)}%)`);
    }
    lines.push("", "*Payment Modes:*");
    lines.push(
      `• Cash: ${formatINR(analytics.paymentTotals.Cash)} | UPI: ${formatINR(analytics.paymentTotals.UPI)} | Card: ${formatINR(analytics.paymentTotals.Card)}`
    );
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2000);
  }

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
    : "border-slate-200 bg-white shadow-sm";

  return (
    <div className="space-y-4 pb-4">
      {/* All-In Spiti Trip Cost (Pool + On-Trip) */}
      {poolTotalPaise > 0 && (
        <div className={`rounded-3xl border p-4 ${isDark ? "border-cyan-500/20 bg-gradient-to-br from-cyan-500/10 via-slate-900/80 to-emerald-500/10" : "border-slate-200 bg-white shadow-xs"}`}>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-cyan-400">
            All-In Spiti Cost (Pool + On-Trip)
          </div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <div className="text-2xl font-black tabular-nums">
              {formatINR(poolTotalPaise + totalGroupSpendPaise)}
            </div>
            <div className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
              ~{formatINR(Math.round((poolTotalPaise + totalGroupSpendPaise) / Math.max(1, members.length)))} / person
            </div>
          </div>
          <div className={`mt-2 flex justify-between text-[11px] tabular-nums ${isDark ? "text-slate-400" : "text-slate-600"}`}>
            <span>Pool (Pkg + GST + Tkt): {formatINR(poolTotalPaise)}</span>
            <span>On-Trip: {formatINR(totalGroupSpendPaise)}</span>
          </div>
        </div>
      )}

      {/* Export Actions */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={exportCsv}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition active:scale-95 ${
            isDark ? "border-slate-800 bg-slate-900/80 text-slate-200" : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <Download className="h-3.5 w-3.5 text-cyan-400" /> Export CSV
        </button>
        <button
          type="button"
          onClick={copyFullReport}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition active:scale-95 ${
            copiedReport
              ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
              : isDark
              ? "border-slate-800 bg-slate-900/80 text-slate-200"
              : "border-slate-200 bg-white text-slate-800"
          }`}
        >
          <Copy className="h-3.5 w-3.5 text-emerald-400" /> {copiedReport ? "Report Copied!" : "WhatsApp Report"}
        </button>
      </div>

      {/* Budget vs Actual */}
      <div className={`rounded-2xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold">Budget vs. Actual</span>
          <span className={`font-semibold tabular-nums ${overBudget ? "text-rose-700 dark:text-rose-400" : "text-teal-700 dark:text-cyan-400"}`}>
            {budgetPaise > 0
              ? `${formatINR(totalGroupSpendPaise)} / ${formatINR(budgetPaise)}`
              : `${formatINR(totalGroupSpendPaise)} (No budget set)`}
          </span>
        </div>
        <div className={`mt-2 h-2.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
          <div
            className={`h-full rounded-full transition-all ${
              overBudget ? "bg-rose-600 dark:bg-rose-500" : "bg-teal-600 dark:bg-gradient-to-r dark:from-cyan-400 dark:to-emerald-400"
            }`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center text-[11px]">
          <div>
            <div className={isDark ? "text-slate-400" : "text-slate-500"}>Per Person</div>
            <div className="font-bold tabular-nums">{formatINR(perPersonAvg)}</div>
          </div>
          <div>
            <div className={isDark ? "text-slate-400" : "text-slate-500"}>Daily Burn</div>
            <div className="font-bold tabular-nums">{formatINR(analytics.avgPerDayPaise)}</div>
          </div>
          <div>
            <div className={isDark ? "text-slate-400" : "text-slate-500"}>Cash Share</div>
            <div className="font-bold tabular-nums text-amber-400">
              {totalGroupSpendPaise > 0
                ? `${Math.round((analytics.paymentTotals.Cash / totalGroupSpendPaise) * 100)}%`
                : "0%"}
            </div>
          </div>
        </div>
      </div>

      {/* Segmented Chart Switcher (Zero-Scroll Insights) */}
      <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
        <div className={`mb-3 grid grid-cols-4 gap-1 rounded-xl p-1 text-[11px] font-semibold ${isDark ? "bg-slate-950/70" : "bg-slate-100"}`}>
          {(
            [
              { id: "category", label: "Category" },
              { id: "members", label: "Members" },
              { id: "timeline", label: "Timeline" },
              { id: "modes", label: "Modes" }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveChart(tab.id)}
              className={`rounded-lg py-1.5 transition ${
                activeChart === tab.id
                  ? isDark
                    ? "bg-cyan-500/20 text-cyan-300 shadow-sm"
                    : "bg-white text-slate-900 shadow-sm"
                  : isDark
                  ? "text-slate-400 hover:text-slate-200"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeChart === "category" && (
          <div>
            {analytics.categories.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">No group expenses yet.</p>
            ) : (
              <div className="flex flex-col items-center gap-4 sm:flex-row">
                <svg viewBox="0 0 110 110" className="h-28 w-28 shrink-0 -rotate-90">
                  <circle
                    cx="55"
                    cy="55"
                    r="42"
                    fill="none"
                    stroke={isDark ? "#1e293b" : "#e2e8f0"}
                    strokeWidth="14"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.category}
                      cx="55"
                      cy="55"
                      r="42"
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="14"
                      strokeDasharray={`${seg.dash} ${seg.circumference - seg.dash}`}
                      strokeDashoffset={-seg.offset}
                    />
                  ))}
                </svg>
                <div className="w-full flex-1 space-y-1.5">
                  {analytics.categories.map((c) => (
                    <div key={c.category} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                        {c.category}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatINR(c.amountPaise)}{" "}
                        <span className="text-[10px] font-normal text-slate-400">({c.pct.toFixed(0)}%)</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeChart === "members" && (
          <div className="space-y-2.5">
            {balances.map((b) => {
              const paidW = (b.totalPaidPaise / analytics.maxMemberBarPaise) * 100;
              const shareW = (b.fairSharePaise / analytics.maxMemberBarPaise) * 100;
              return (
                <div key={b.member.id} className="space-y-1 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span>{b.member.name.split(" ")[0]}</span>
                    <span className="tabular-nums text-[11px] text-slate-400">
                      Paid {formatINR(b.totalPaidPaise)} • Share {formatINR(b.fairSharePaise)}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
                      <div className="h-full rounded-full bg-cyan-400" style={{ width: `${paidW}%` }} />
                    </div>
                    <div className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
                      <div className="h-full rounded-full bg-emerald-400/80" style={{ width: `${shareW}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center gap-4 pt-1 text-[10px] text-slate-400">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-cyan-400" /> Paid</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400/80" /> Fair Share</span>
            </div>
          </div>
        )}

        {activeChart === "timeline" && (
          <div>
            {analytics.days.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">No day-wise expenses yet.</p>
            ) : (
              <div className="flex h-32 items-end gap-2 pt-4">
                {analytics.days.map((d) => {
                  const hPct = analytics.maxDayPaise > 0 ? Math.max(8, (d.amountPaise / analytics.maxDayPaise) * 100) : 8;
                  return (
                    <div key={d.date} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                      <span className="truncate text-[9px] font-semibold tabular-nums text-cyan-400">
                        {formatINR(d.amountPaise)}
                      </span>
                      <div className="flex w-full flex-1 items-end">
                        <div
                          className="w-full rounded-t-lg bg-gradient-to-t from-cyan-500/80 to-emerald-400/90"
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                      <span className="truncate text-[9px] text-slate-400">{d.date.slice(5)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeChart === "modes" && (
          <div className="grid grid-cols-3 gap-2 text-center">
            {(["Cash", "UPI", "Card"] as const).map((mode) => (
              <div
                key={mode}
                className={`rounded-xl border p-2.5 ${
                  isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
                }`}
              >
                <div className="text-[11px] text-slate-400">{mode}</div>
                <div className="mt-0.5 text-sm font-extrabold tabular-nums">
                  {formatINR(analytics.paymentTotals[mode])}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Trip Highlights */}
      <div className={`rounded-2xl border p-4 ${cardBg}`}>
        <div className="mb-2.5 flex items-center gap-1.5">
          <Award className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold">Trip Highlights</h3>
        </div>
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className={`rounded-xl border p-2.5 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-400">Top Spender</div>
            <div className="mt-0.5 font-bold">
              {analytics.topSpender && analytics.topSpender.totalPaidPaise > 0
                ? `${analytics.topSpender.member.name} (${formatINR(analytics.topSpender.totalPaidPaise)})`
                : "—"}
            </div>
          </div>
          <div className={`rounded-xl border p-2.5 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-400">Biggest Expense</div>
            <div className="mt-0.5 truncate font-bold">
              {analytics.biggestExpense
                ? `${analytics.biggestExpense.title} (${formatINR(analytics.biggestExpense.amountPaise)})`
                : "—"}
            </div>
          </div>
          <div className={`rounded-xl border p-2.5 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-400">Most Expensive Day</div>
            <div className="mt-0.5 font-bold">
              {analytics.mostExpensiveDay
                ? `${analytics.mostExpensiveDay.date} (${formatINR(analytics.mostExpensiveDay.amountPaise)})`
                : "—"}
            </div>
          </div>
          <div className={`rounded-xl border p-2.5 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-400">Avg Spend / Day</div>
            <div className="mt-0.5 font-bold tabular-nums">{formatINR(analytics.avgPerDayPaise)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
