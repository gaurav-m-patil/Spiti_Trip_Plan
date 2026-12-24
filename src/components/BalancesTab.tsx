import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Trash2, Wallet, X } from "lucide-react";
import { canModifySettlement } from "../lib/access";
import { buildUpiLink, formatINR, toPaise } from "../lib/currency";
import { computeUnifiedBalances, simplifyDebts } from "../lib/settlement";
import type {
  Member,
  MemberBalance,
  MemberCollectionStatus,
  PaymentMode,
  SettlementDoc,
  SimplifiedTransfer
} from "../types/trip";

interface BalancesTabProps {
  members: Member[];
  currentUser: Member;
  balances: MemberBalance[];
  transfers: SimplifiedTransfer[];
  poolStatuses: MemberCollectionStatus[];
  settlements: SettlementDoc[];
  totalGroupSpendPaise: number;
  cashSpentPaise: number;
  kittyRemainingPaise: number;
  kittyTotalInPaise: number;
  canEdit: boolean;
  isDark: boolean;
  onInspectMember?: (memberId: string) => void;
  onRecordSettlement: (params: {
    fromMemberId: string;
    toMemberId: string;
    amountPaise: number;
    paymentMode: PaymentMode;
    includePoolDues?: boolean;
    note?: string;
  }) => Promise<void>;
  onDeleteSettlement: (id: string) => Promise<void>;
}

export function BalancesTab({
  members,
  currentUser,
  balances,
  transfers,
  poolStatuses,
  settlements,
  totalGroupSpendPaise,
  cashSpentPaise,
  kittyRemainingPaise,
  kittyTotalInPaise,
  canEdit,
  isDark,
  onInspectMember,
  onRecordSettlement,
  onDeleteSettlement
}: BalancesTabProps) {
  const [copied, setCopied] = useState(false);
  const [includePoolDues, setIncludePoolDues] = useState(false);
  const [showSettlements, setShowSettlements] = useState(false);
  const [settleTarget, setSettleTarget] = useState<SimplifiedTransfer | null>(null);
  const [settleAmountInput, setSettleAmountInput] = useState("");
  const [settleMode, setSettleMode] = useState<PaymentMode>("UPI");
  const [submitting, setSubmitting] = useState(false);

  const displayedBalances = useMemo(
    () => (includePoolDues ? computeUnifiedBalances(balances, poolStatuses) : balances),
    [includePoolDues, balances, poolStatuses]
  );

  const displayedTransfers = useMemo(
    () => (includePoolDues ? simplifyDebts(displayedBalances) : transfers),
    [includePoolDues, displayedBalances, transfers]
  );

  const cashOverKitty = kittyTotalInPaise > 0 && cashSpentPaise > kittyTotalInPaise;

  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.id, m])),
    [members]
  );

  const perPersonAvgPaise = members.length > 0 ? Math.round(totalGroupSpendPaise / members.length) : 0;

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
    : "border-slate-200 bg-white shadow-sm";

  function openSettleModal(t: SimplifiedTransfer) {
    setSettleTarget(t);
    setSettleAmountInput(String(t.amountPaise / 100));
    setSettleMode("UPI");
  }

  async function confirmSettlement(e: React.FormEvent) {
    e.preventDefault();
    if (!settleTarget || submitting) return;
    const paise = toPaise(parseFloat(settleAmountInput));
    if (paise <= 0) return;
    setSubmitting(true);
    try {
      await onRecordSettlement({
        fromMemberId: settleTarget.fromMemberId,
        toMemberId: settleTarget.toMemberId,
        amountPaise: paise,
        paymentMode: settleMode,
        includePoolDues,
        note: paise < settleTarget.amountPaise ? "Partial settlement" : "Full settlement"
      });
      setSettleTarget(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyWhatsAppSummary() {
    const lines: string[] = [
      "*❄️ Spiti Trip — Settlement Summary*",
      `Total Group Spend: ${formatINR(totalGroupSpendPaise)}`,
      `Per-Person Avg: ${formatINR(perPersonAvgPaise)}`,
      ""
    ];

    if (displayedTransfers.length === 0) {
      lines.push("✅ All settled up! Zero pending dues.");
    } else {
      lines.push(
        includePoolDues
          ? "*Combined Final Settlement (Pool + On-Trip):*"
          : "*Who Pays Whom (Minimum Transfers):*"
      );
      for (const t of displayedTransfers) {
        const from = memberMap.get(t.fromMemberId)?.name ?? t.fromMemberId;
        const to = memberMap.get(t.toMemberId)?.name ?? t.toMemberId;
        lines.push(`• ${from} → ${to}: ${formatINR(t.amountPaise)}`);
      }
    }

    lines.push("", "*Member Net Balances:*");
    for (const b of displayedBalances) {
      const sign = b.netPaise > 0 ? "Gets back" : b.netPaise < 0 ? "Owes" : "Settled";
      lines.push(
        `• ${b.member.name}: Paid ${formatINR(b.totalPaidPaise)} | Share ${formatINR(b.fairSharePaise)} | ${sign} ${formatINR(Math.abs(b.netPaise))}`
      );
    }

    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Top Summary KPIs */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Total Group Spend
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums text-slate-900 dark:text-cyan-400">
            {formatINR(totalGroupSpendPaise)}
          </div>
        </div>
        <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
          <div className={`text-[11px] font-medium ${isDark ? "text-slate-400" : "text-slate-500"}`}>
            Per-Person Avg
          </div>
          <div className="mt-1 text-xl font-extrabold tabular-nums">
            {formatINR(perPersonAvgPaise)}
          </div>
        </div>
        {kittyTotalInPaise > 0 && (
          <div className={`col-span-2 rounded-2xl border p-3.5 sm:col-span-1 ${cardBg}`}>
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
              <Wallet className="h-3.5 w-3.5" /> Common Kitty Left
            </div>
            <div className="mt-1 text-xl font-extrabold tabular-nums text-emerald-400">
              {formatINR(kittyRemainingPaise)}
            </div>
          </div>
        )}
      </div>

      {/* Cash Burn Alert */}
      {cashOverKitty && (
        <div className="flex items-center gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Cash spend ({formatINR(cashSpentPaise)}) exceeded Common Kitty pool ({formatINR(kittyTotalInPaise)}) — carry extra cash before Kaza!
          </span>
        </div>
      )}

      {/* Minimum Cash Flow Transfers */}
      <div className={`rounded-2xl border p-4 ${cardBg}`}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Who Pays Whom</h2>
            <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Simplified to minimum {displayedTransfers.length} transfer{displayedTransfers.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIncludePoolDues((v) => !v)}
              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                includePoolDues
                  ? "border-slate-900 bg-slate-900 text-white dark:border-cyan-400 dark:bg-cyan-500/15 dark:text-cyan-300"
                  : isDark
                  ? "border-slate-700 bg-slate-800 text-slate-300"
                  : "border-slate-200 bg-slate-100 text-slate-700"
              }`}
            >
              {includePoolDues ? "Pool + Trip ✓" : "+ Pool Dues"}
            </button>
            <button
              type="button"
              onClick={copyWhatsAppSummary}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                copied
                  ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                  : isDark
                  ? "border-slate-700 bg-slate-800 text-slate-200 hover:border-cyan-500"
                  : "border-slate-200 bg-slate-100 text-slate-800"
              }`}
            >
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied!" : "WhatsApp"}
            </button>
          </div>
        </div>

        {displayedTransfers.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            All {members.length} travelers are completely settled up!
          </div>
        ) : (
          <div className="space-y-2.5">
            {displayedTransfers.map((t, idx) => {
              const from = memberMap.get(t.fromMemberId);
              const to = memberMap.get(t.toMemberId);
              if (!from || !to) return null;
              const upiHref = to.upiId
                ? buildUpiLink({
                    upiId: to.upiId,
                    payeeName: to.name,
                    amountPaise: t.amountPaise,
                    note: `Spiti Trip: ${from.name} to ${to.name}`
                  })
                : null;

              return (
                <div
                  key={`${t.fromMemberId}-${t.toMemberId}-${idx}`}
                  className={`rounded-xl border p-3 ${
                    isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                        style={{ backgroundColor: from.color }}
                      >
                        {from.initials}
                      </span>
                      <span className="truncate text-xs font-semibold">{from.name}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                        style={{ backgroundColor: to.color }}
                      >
                        {to.initials}
                      </span>
                      <span className="truncate text-xs font-semibold">{to.name}</span>
                    </div>
                    <span className="shrink-0 text-base font-extrabold tabular-nums text-slate-900 dark:text-cyan-400">
                      {formatINR(t.amountPaise)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    {upiHref && (
                      <a
                        href={upiHref}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-xs font-semibold text-indigo-300 transition active:scale-95"
                      >
                        UPI Pay <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openSettleModal(t)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition active:scale-95"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Settled
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Member Breakdown Cards */}
      <div className="grid grid-cols-2 gap-2">
        {displayedBalances.map((b) => {
          const isPositive = b.netPaise > 0;
          const isNegative = b.netPaise < 0;
          const firstName = b.member.name.split(" ")[0];
          return (
            <button
              key={b.member.id}
              type="button"
              onClick={() => onInspectMember?.(b.member.id)}
              title="Tap to view member's expenses"
              className={`rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${cardBg} hover:border-cyan-500/40`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-slate-950"
                    style={{ backgroundColor: b.member.color }}
                  >
                    {b.member.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{firstName}</div>
                    <div className={`text-[9px] font-semibold ${isPositive ? "text-emerald-700 dark:text-emerald-400" : isNegative ? "text-rose-700 dark:text-rose-400" : "text-slate-500"}`}>
                      {isPositive ? "Gets Back" : isNegative ? "Owes" : "Settled"}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div
                    className={`text-xs font-extrabold tabular-nums ${
                      isPositive
                        ? "text-emerald-700 dark:text-emerald-400"
                        : isNegative
                        ? "text-rose-700 dark:text-rose-400"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {isPositive ? "+" : ""}
                    {formatINR(b.netPaise)}
                  </div>
                </div>
              </div>

              <div className={`mt-2 flex items-center justify-between border-t pt-1.5 text-[10px] tabular-nums ${isDark ? "border-slate-800 text-slate-400" : "border-slate-200 text-slate-600"}`}>
                <span>
                  Paid <span className={`font-semibold ${isDark ? "text-slate-200" : "text-slate-900"}`}>{formatINR(b.totalPaidPaise)}</span>
                </span>
                <span>
                  Share <span className={`font-semibold ${isDark ? "text-slate-200" : "text-slate-900"}`}>{formatINR(b.fairSharePaise)}</span>
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Settlement History (Collapsible) */}
      {settlements.length > 0 && (
        <div className={`rounded-2xl border p-3 ${cardBg}`}>
          <button
            type="button"
            onClick={() => setShowSettlements((prev) => !prev)}
            className="flex w-full items-center justify-between text-left"
          >
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Recorded Settlements ({settlements.length})
            </span>
            {showSettlements ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>
          {showSettlements && (
            <div className="mt-2.5 space-y-2">
              {settlements.map((s) => {
                const from = memberMap.get(s.fromMemberId)?.name ?? s.fromMemberId;
                const to = memberMap.get(s.toMemberId)?.name ?? s.toMemberId;
                return (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div>
                      <span className="font-semibold">{from}</span> paid{" "}
                      <span className="font-semibold">{to}</span>
                      <span className={`ml-2 text-[10px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                        {s.paymentMode} • {s.date}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {formatINR(s.amountPaise)}
                      </span>
                      {canEdit && canModifySettlement(s, currentUser) && (
                        <button
                          type="button"
                          onClick={() => onDeleteSettlement(s.id)}
                          aria-label="Delete settlement"
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Settle Up Modal (supports partial or full) */}
      {settleTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setSettleTarget(null)}
        >
          <form
            onSubmit={confirmSettlement}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">Record Settlement</h3>
              <button type="button" onClick={() => setSettleTarget(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className={`mb-3 text-xs ${isDark ? "text-slate-400" : "text-slate-600"}`}>
              <span className="font-semibold text-cyan-400">
                {memberMap.get(settleTarget.fromMemberId)?.name}
              </span>{" "}
              paying{" "}
              <span className="font-semibold text-emerald-400">
                {memberMap.get(settleTarget.toMemberId)?.name}
              </span>{" "}
              (Full due: {formatINR(settleTarget.amountPaise)})
            </p>

            <label className="block text-[11px] font-semibold uppercase text-slate-400">
              Amount (₹) — edit for partial settlement
            </label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              value={settleAmountInput}
              onChange={(e) => setSettleAmountInput(e.target.value)}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-lg font-bold tabular-nums outline-none ${
                isDark ? "border-slate-800 bg-slate-900 text-white" : "border-slate-200 bg-slate-50"
              }`}
            />

            <div className="mt-3 flex gap-2">
              {(["UPI", "Cash", "Card"] as const).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setSettleMode(pm)}
                  className={`flex-1 rounded-xl border py-1.5 text-xs font-semibold ${
                    settleMode === pm
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                      : isDark
                      ? "border-slate-800 bg-slate-900 text-slate-400"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="mt-4 w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 transition active:scale-[0.99] disabled:opacity-50"
            >
              {submitting ? "Recording..." : "Confirm Settlement"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
