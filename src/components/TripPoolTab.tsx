import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Copy, ExternalLink, Plus, Ticket, Trash2, Users, Wallet, X } from "lucide-react";
import { DEFAULT_PACKAGE_TIERS } from "../lib/constants";
import { buildUpiLink, formatINR, toPaise } from "../lib/currency";
import { computeTripCollections } from "../lib/settlement";
import type {
  Member,
  MemberCollectionStatus,
  PackageTiersConfig,
  PaymentMode,
  SharingTier,
  TripCollectionDoc,
  TripMetaDoc
} from "../types/trip";

interface TripPoolTabProps {
  meta: TripMetaDoc;
  collections: TripCollectionDoc[];
  canEdit: boolean;
  isDark: boolean;
  onSaveMeta: (nextMeta: TripMetaDoc) => Promise<void>;
  onUpdateMember: (memberId: string, patch: Partial<Member>) => Promise<void>;
  onAddCollection: (params: {
    memberId: string;
    amountPaise: number;
    paymentMode: PaymentMode;
    note?: string;
    date: string;
  }) => Promise<void>;
  onDeleteCollection: (id: string) => Promise<void>;
}

const INSTALLMENT_CHIPS = [
  "Lumpsum Part 1",
  "Lumpsum Part 2",
  "Ticket Share",
  "Final Balance"
];

function todayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function tierShortLabel(tier: SharingTier): string {
  if (tier === "2-sharing") return "2-Sh";
  if (tier === "3-sharing") return "3-Sh";
  return "Custom";
}

export function TripPoolTab({
  meta,
  collections,
  canEdit,
  isDark,
  onSaveMeta,
  onUpdateMember,
  onAddCollection,
  onDeleteCollection
}: TripPoolTabProps) {
  const packageTiers: PackageTiersConfig = {
    twoSharingPaise: meta.packageTiers?.twoSharingPaise ?? DEFAULT_PACKAGE_TIERS.twoSharingPaise,
    threeSharingPaise: meta.packageTiers?.threeSharingPaise ?? DEFAULT_PACKAGE_TIERS.threeSharingPaise,
    gstPercent: meta.packageTiers?.gstPercent ?? DEFAULT_PACKAGE_TIERS.gstPercent,
    groupGoingTicketPaise: meta.packageTiers?.groupGoingTicketPaise ?? DEFAULT_PACKAGE_TIERS.groupGoingTicketPaise ?? 0,
    groupReturnTicketPaise: meta.packageTiers?.groupReturnTicketPaise ?? DEFAULT_PACKAGE_TIERS.groupReturnTicketPaise ?? 0
  };

  const summary = useMemo(
    () => computeTripCollections(meta.members, packageTiers, collections),
    [meta.members, packageTiers, collections]
  );

  const sortedCollections = useMemo(
    () =>
      [...collections].sort(
        (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
      ),
    [collections]
  );

  const memberMap = useMemo(
    () => new Map(meta.members.map((m) => [m.id, m])),
    [meta.members]
  );

  const [editingGroupTickets, setEditingGroupTickets] = useState(false);
  const [groupGoingInput, setGroupGoingInput] = useState(
    String((packageTiers.groupGoingTicketPaise ?? 0) / 100)
  );
  const [groupReturnInput, setGroupReturnInput] = useState(
    String((packageTiers.groupReturnTicketPaise ?? 0) / 100)
  );

  const [editingTiers, setEditingTiers] = useState(false);
  const [twoSharingInput, setTwoSharingInput] = useState(String(packageTiers.twoSharingPaise / 100));
  const [threeSharingInput, setThreeSharingInput] = useState(String(packageTiers.threeSharingPaise / 100));
  const [gstInput, setGstInput] = useState(String(packageTiers.gstPercent));

  // Collapsible Lumpsum Payments history (collapsed by default for zero-scroll)
  const [showHistory, setShowHistory] = useState(false);

  // Unified Member Quick Sheet (Tier + Add Lumpsum Part in 1 tap)
  const [activeMemberId, setActiveMemberId] = useState<string | null>(null);
  const [memberTier, setMemberTier] = useState<SharingTier>("3-sharing");
  const [memberCustomPkg, setMemberCustomPkg] = useState("");
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("UPI");
  const [payNote, setPayNote] = useState("Lumpsum Part 1");
  const [payDate, setPayDate] = useState(todayStr);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedReminder, setCopiedReminder] = useState(false);

  const activeStatus: MemberCollectionStatus | null = activeMemberId
    ? summary.statuses.find((s) => s.member.id === activeMemberId) ?? null
    : null;

  const glassCard = isDark
    ? "border-white/10 bg-white/[0.03] backdrop-blur-md"
    : "border-slate-200 bg-white shadow-xs";

  const overallPct =
    summary.totalExpectedPaise > 0
      ? Math.min(100, (summary.totalCollectedPaise / summary.totalExpectedPaise) * 100)
      : 0;

  async function saveGroupTickets(e: React.FormEvent) {
    e.preventDefault();
    await onSaveMeta({
      ...meta,
      packageTiers: {
        ...packageTiers,
        groupGoingTicketPaise: Math.max(0, toPaise(parseFloat(groupGoingInput) || 0)),
        groupReturnTicketPaise: Math.max(0, toPaise(parseFloat(groupReturnInput) || 0))
      }
    });
    setEditingGroupTickets(false);
  }

  async function saveTiers(e: React.FormEvent) {
    e.preventDefault();
    await onSaveMeta({
      ...meta,
      packageTiers: {
        ...packageTiers,
        twoSharingPaise: Math.max(0, toPaise(parseFloat(twoSharingInput) || 0)),
        threeSharingPaise: Math.max(0, toPaise(parseFloat(threeSharingInput) || 0)),
        gstPercent: Math.max(0, parseFloat(gstInput) || 0)
      }
    });
    setEditingTiers(false);
  }

  function openMemberSheet(st: MemberCollectionStatus) {
    setActiveMemberId(st.member.id);
    setMemberTier(st.sharingTier);
    setMemberCustomPkg(String((st.member.customPackagePaise ?? 0) / 100));
    setPayAmountInput(st.remainingPaise > 0 ? String(Math.min(st.remainingPaise, toPaise(10000)) / 100) : "");
    setPayMode("UPI");
    setPayNote("Lumpsum Part 1");
    setPayDate(todayStr());
  }

  async function handleQuickTierChange(tier: SharingTier) {
    if (!activeStatus || !canEdit) return;
    setMemberTier(tier);
    if (tier !== "custom") {
      await onUpdateMember(activeStatus.member.id, { sharingTier: tier });
    }
  }

  async function handleSaveCustomTier() {
    if (!activeStatus || !canEdit) return;
    await onUpdateMember(activeStatus.member.id, {
      sharingTier: "custom",
      customPackagePaise: Math.max(0, toPaise(parseFloat(memberCustomPkg) || 0))
    });
  }

  async function submitInstallment(e: React.FormEvent) {
    e.preventDefault();
    if (!activeMemberId || !canEdit || submitting) return;
    const paise = toPaise(parseFloat(payAmountInput));
    if (paise <= 0) return;
    setSubmitting(true);
    try {
      await onAddCollection({
        memberId: activeMemberId,
        amountPaise: paise,
        paymentMode: payMode,
        note: payNote.trim() || "Lumpsum",
        date: payDate
      });
      setActiveMemberId(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyCollectionSummary() {
    const lines = [
      "*🏔️ Spiti Trip — Package, GST & Ticket Collection*",
      `Package (${packageTiers.gstPercent}% GST incl.): ${formatINR(summary.totalPackageWithGstPaise)}`,
      `Tickets (Going + Return, no GST): ${formatINR(summary.totalTicketsPaise)}`,
      `Grand Total: ${formatINR(summary.totalExpectedPaise)}`,
      `Collected: ${formatINR(summary.totalCollectedPaise)} | Pending: ${formatINR(summary.totalPendingPaise)}`,
      ""
    ];
    for (const st of summary.statuses) {
      const statusText =
        st.remainingPaise <= 0 && st.totalDuePaise > 0
          ? "✅ Full Paid"
          : `Due ${formatINR(st.remainingPaise)}`;
      lines.push(
        `• ${st.member.name} (${st.sharingTier}): Paid ${formatINR(st.paidPaise)} / ${formatINR(st.totalDuePaise)} — ${statusText}`
      );
    }
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const perPersonTicketPaise = Math.round(summary.totalTicketsPaise / Math.max(1, meta.members.length));

  return (
    <div className="space-y-2.5 pb-2">
      {/* Compact 1-Glance Hero Card */}
      <div className={`rounded-2xl border p-3.5 ${isDark ? "border-cyan-500/20 bg-gradient-to-br from-cyan-500/10 via-slate-900/80 to-emerald-500/10" : "border-slate-200 bg-white shadow-xs"}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-cyan-400">
              Trip Collection Overview
            </div>
            <div className="text-xl font-black tracking-tight tabular-nums">
              {formatINR(summary.totalExpectedPaise)}
            </div>
          </div>
          <button
            type="button"
            onClick={copyCollectionSummary}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
              copied
                ? "border-emerald-400 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : isDark
                ? "border-white/10 bg-white/5 text-slate-200"
                : "border-slate-200 bg-slate-50 text-slate-800"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Share"}
          </button>
        </div>

        <div className={`mt-2 h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800/90" : "bg-slate-100"}`}>
          <div
            className="h-full rounded-full bg-teal-600 dark:bg-gradient-to-r dark:from-cyan-400 dark:to-emerald-400 transition-all"
            style={{ width: `${overallPct}%` }}
          />
        </div>

        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
          <div className={`rounded-xl border px-2 py-1.5 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-500 dark:text-emerald-400">Collected</div>
            <div className="text-xs font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatINR(summary.totalCollectedPaise)}
            </div>
          </div>
          <div className={`rounded-xl border px-2 py-1.5 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-500 dark:text-amber-400">Pending</div>
            <div className="text-xs font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
              {formatINR(summary.totalPendingPaise)}
            </div>
          </div>
          <div className={`rounded-xl border px-2 py-1.5 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-500 dark:text-cyan-400">For Package</div>
            <div className="text-xs font-extrabold tabular-nums text-slate-900 dark:text-cyan-400">
              {formatINR(Math.max(0, summary.netAfterTicketsPaise))}
            </div>
          </div>
        </div>
      </div>

      {/* Compact 2-Column Setup: Package+GST & Common Tickets */}
      <div className="grid grid-cols-2 gap-2">
        <div className={`rounded-2xl border p-2.5 ${glassCard}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-bold">
              <Users className="h-3.5 w-3.5 text-teal-700 dark:text-cyan-400" /> Pkg + {packageTiers.gstPercent}% GST
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setTwoSharingInput(String(packageTiers.twoSharingPaise / 100));
                  setThreeSharingInput(String(packageTiers.threeSharingPaise / 100));
                  setGstInput(String(packageTiers.gstPercent));
                  setEditingTiers((v) => !v);
                }}
                className="text-[11px] font-semibold text-teal-700 dark:text-cyan-400 hover:underline"
              >
                {editingTiers ? "Close" : "Edit"}
              </button>
            )}
          </div>
          {!editingTiers ? (
            <div className="mt-1.5 space-y-0.5 text-[11px] tabular-nums">
              <div className="text-slate-500 dark:text-slate-400">
                2-Sh ({summary.twoSharingCount}) • 3-Sh ({summary.threeSharingCount})
              </div>
              <div className="font-extrabold text-slate-900 dark:text-cyan-400">
                {formatINR(summary.totalPackageWithGstPaise)}
              </div>
            </div>
          ) : (
            <form onSubmit={saveTiers} className="mt-2 space-y-1.5">
              <input
                type="number"
                inputMode="decimal"
                placeholder="2-Sh ₹"
                value={twoSharingInput}
                onChange={(e) => setTwoSharingInput(e.target.value)}
                className={`w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                }`}
              />
              <div className="flex gap-1">
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="3-Sh ₹"
                  value={threeSharingInput}
                  onChange={(e) => setThreeSharingInput(e.target.value)}
                  className={`min-w-0 flex-1 rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
                <input
                  type="number"
                  inputMode="decimal"
                  placeholder="GST%"
                  value={gstInput}
                  onChange={(e) => setGstInput(e.target.value)}
                  className={`w-12 rounded-lg border px-1.5 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <button type="submit" className="w-full rounded-lg bg-slate-900 py-1 text-[11px] font-bold text-white dark:bg-cyan-400 dark:text-slate-950">
                Save
              </button>
            </form>
          )}
        </div>

        <div className={`rounded-2xl border p-2.5 ${glassCard}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1 text-[11px] font-bold">
              <Ticket className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" /> Tickets (÷ {meta.members.length})
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setGroupGoingInput(String((packageTiers.groupGoingTicketPaise ?? 0) / 100));
                  setGroupReturnInput(String((packageTiers.groupReturnTicketPaise ?? 0) / 100));
                  setEditingGroupTickets((v) => !v);
                }}
                className="text-[11px] font-semibold text-teal-700 dark:text-cyan-400 hover:underline"
              >
                {editingGroupTickets ? "Close" : "Edit"}
              </button>
            )}
          </div>
          {!editingGroupTickets ? (
            <div className="mt-1.5 space-y-0.5 text-[11px] tabular-nums">
              <div className="truncate text-slate-500 dark:text-slate-400">
                Go {formatINR(packageTiers.groupGoingTicketPaise ?? 0)} • Ret {(packageTiers.groupReturnTicketPaise ?? 0) > 0 ? formatINR(packageTiers.groupReturnTicketPaise ?? 0) : "—"}
              </div>
              <div className="font-extrabold text-amber-700 dark:text-amber-400">
                {formatINR(perPersonTicketPaise)} / person
              </div>
            </div>
          ) : (
            <form onSubmit={saveGroupTickets} className="mt-2 space-y-1.5">
              <input
                type="number"
                inputMode="decimal"
                placeholder="Going Total ₹"
                value={groupGoingInput}
                onChange={(e) => setGroupGoingInput(e.target.value)}
                className={`w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                }`}
              />
              <input
                type="number"
                inputMode="decimal"
                placeholder="Return Total ₹"
                value={groupReturnInput}
                onChange={(e) => setGroupReturnInput(e.target.value)}
                className={`w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                }`}
              />
              <button type="submit" className="w-full rounded-lg bg-slate-900 py-1 text-[11px] font-bold text-white dark:bg-amber-400 dark:text-slate-950">
                Split ÷ {meta.members.length}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Organizer Pool Status Bar */}
      {summary.totalTicketsPaise > 0 && (
        <div className={`flex items-center justify-between rounded-xl border px-3 py-1.5 text-[11px] ${isDark ? "border-emerald-500/25 bg-emerald-500/5" : "border-emerald-200 bg-emerald-50"}`}>
          <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
            <Wallet className="h-3.5 w-3.5" />
            {summary.netAfterTicketsPaise >= 0
              ? `After ${formatINR(summary.totalTicketsPaise)} tickets:`
              : `Need ${formatINR(Math.abs(summary.netAfterTicketsPaise))} for tickets`}
          </span>
          {summary.netAfterTicketsPaise >= 0 && (
            <span className="font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatINR(summary.netAfterTicketsPaise)} for Pkg
            </span>
          )}
        </div>
      )}

      {/* 2-Column Compact Member Boxes (Zero Scroll! Tap box for Tier + Add Part) */}
      <div className="grid grid-cols-2 gap-2">
        {summary.statuses.map((st) => {
          const pct = st.totalDuePaise > 0 ? Math.min(100, (st.paidPaise / st.totalDuePaise) * 100) : 0;
          const settled = st.remainingPaise <= 0 && st.totalDuePaise > 0;
          return (
            <button
              key={st.member.id}
              type="button"
              onClick={() => openMemberSheet(st)}
              className={`rounded-2xl border p-2.5 text-left transition active:scale-[0.98] ${glassCard} ${
                isDark ? "hover:border-cyan-400/40" : "hover:border-slate-400"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-slate-950"
                    style={{ backgroundColor: st.member.color }}
                  >
                    {st.member.initials}
                  </span>
                  <span className="truncate text-xs font-bold">{st.member.name}</span>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                  {tierShortLabel(st.sharingTier)}
                </span>
              </div>

              <div className="mt-2 flex items-baseline justify-between gap-1">
                {settled ? (
                  <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-3 w-3" /> Paid
                  </span>
                ) : (
                  <span className="text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
                    {formatINR(st.remainingPaise)}
                  </span>
                )}
                <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                  {formatINR(st.paidPaise)}/{formatINR(st.totalDuePaise)}
                </span>
              </div>

              <div className={`mt-1.5 h-1 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}>
                <div
                  className={`h-full rounded-full ${settled ? "bg-emerald-600 dark:bg-emerald-400" : "bg-teal-600 dark:bg-cyan-400"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </button>
          );
        })}
      </div>

      {/* Collapsible Date-Sorted Lumpsum Payments History */}
      {sortedCollections.length > 0 && (
        <div className={`rounded-2xl border ${glassCard}`}>
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-bold"
          >
            <span>Lumpsum Payments ({sortedCollections.length})</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-cyan-400">
              {showHistory ? (
                <>Hide <ChevronUp className="h-3.5 w-3.5" /></>
              ) : (
                <>View <ChevronDown className="h-3.5 w-3.5" /></>
              )}
            </span>
          </button>

          {showHistory && (
            <div className="space-y-1.5 border-t border-slate-200 px-3 py-2.5 dark:border-white/10">
              {sortedCollections.map((c) => {
                const name = memberMap.get(c.memberId)?.name ?? c.memberId;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between rounded-xl border px-2.5 py-1.5 text-xs ${
                      isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-semibold">{name}</span>
                      {c.note && <span className="ml-1 text-slate-500 dark:text-slate-400">• {c.note}</span>}
                      <div className="text-[10px] text-slate-500">
                        {c.date} • {c.paymentMode}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatINR(c.amountPaise)}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onDeleteCollection(c.id)}
                          aria-label="Delete installment"
                          className="text-slate-400 hover:text-rose-500"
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

      {/* Unified 1-Tap Member Quick Sheet (Tier + Add Lumpsum Part in One Place) */}
      {activeStatus && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
          onClick={() => setActiveMemberId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl ${
              isDark ? "border-white/10 bg-[#0b1220] text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                  style={{ backgroundColor: activeStatus.member.color }}
                >
                  {activeStatus.member.initials}
                </span>
                <div>
                  <h3 className="text-sm font-bold">{activeStatus.member.name}</h3>
                  <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                    {formatINR(activeStatus.packageBasePaise)} + {formatINR(activeStatus.gstPaise)} GST + {formatINR(activeStatus.ticketsTotalPaise)} Tkt ={" "}
                    <strong className={isDark ? "text-slate-200" : "text-slate-900"}>{formatINR(activeStatus.totalDuePaise)}</strong>
                  </p>
                </div>
              </div>
              <button type="button" aria-label="Close member sheet" onClick={() => setActiveMemberId(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 1-Tap Room Sharing Tier Switch */}
            <div className="mb-4">
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Room Sharing Tier
              </label>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {(["2-sharing", "3-sharing", "custom"] as const).map((tier) => (
                  <button
                    key={tier}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => void handleQuickTierChange(tier)}
                    className={`rounded-xl border py-1.5 text-xs font-semibold capitalize transition ${
                      memberTier === tier
                        ? "border-slate-900 bg-slate-900 text-white dark:border-cyan-400 dark:bg-cyan-500/15 dark:text-cyan-300"
                        : isDark
                        ? "border-white/10 bg-white/5 text-slate-400"
                        : "border-slate-200 bg-slate-50 text-slate-600"
                    } disabled:opacity-60`}
                  >
                    {tier}
                  </button>
                ))}
              </div>
              {memberTier === "custom" && canEdit && (
                <div className="mt-2 flex gap-1.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    placeholder="Custom Package Base ₹"
                    value={memberCustomPkg}
                    onChange={(e) => setMemberCustomPkg(e.target.value)}
                    className={`flex-1 rounded-xl border px-3 py-1.5 text-xs font-bold tabular-nums outline-none ${
                      isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveCustomTier()}
                    className="rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white dark:bg-cyan-400 dark:text-slate-950"
                  >
                    Set
                  </button>
                </div>
              )}
            </div>

            {/* 1-Tap UPI Pay & WhatsApp Reminder when balance is pending */}
            {activeStatus.remainingPaise > 0 && (() => {
              const organizer = meta.members.find((m) => m.id === "m1") ?? meta.members[0];
              const upiUrl = organizer?.upiId
                ? buildUpiLink({
                    upiId: organizer.upiId,
                    payeeName: organizer.name,
                    amountPaise: activeStatus.remainingPaise,
                    note: `Spiti Trip Pool (${activeStatus.member.name.split(" ")[0]})`
                  })
                : null;
              return (
                <div className="mb-3 flex gap-1.5">
                  {upiUrl && (
                    <a
                      href={upiUrl}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-cyan-500 py-1.5 text-[11px] font-bold text-slate-950"
                    >
                      <ExternalLink className="h-3 w-3" /> Pay {formatINR(activeStatus.remainingPaise)} UPI
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      const first = activeStatus.member.name.split(" ")[0];
                      const msg = `Hey ${first}! Spiti Pool update: Total ${formatINR(activeStatus.totalDuePaise)} • Paid ${formatINR(activeStatus.paidPaise)} • Pending ${formatINR(activeStatus.remainingPaise)}${organizer?.upiId ? ` (UPI: ${organizer.upiId})` : ""}.`;
                      await navigator.clipboard.writeText(msg);
                      setCopiedReminder(true);
                      setTimeout(() => setCopiedReminder(false), 2000);
                    }}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-semibold ${
                      isDark ? "border-white/10 bg-white/5 text-slate-200" : "border-slate-200 bg-slate-100 text-slate-800"
                    }`}
                  >
                    <Copy className="h-3 w-3" />
                    {copiedReminder ? "Copied Reminder!" : "Copy Reminder"}
                  </button>
                </div>
              );
            })()}

            {/* 1-Tap Add Lumpsum Part (Admin only) */}
            {canEdit ? (
              <form onSubmit={submitInstallment} className="space-y-2.5 border-t border-slate-200 pt-3.5 dark:border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Add Lumpsum Payment
                  </span>
                  <span className="text-xs font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    Due: {formatINR(Math.max(0, activeStatus.remainingPaise))}
                  </span>
                </div>

                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="1"
                  placeholder="₹ Amount"
                  value={payAmountInput}
                  onChange={(e) => setPayAmountInput(e.target.value)}
                  className={`w-full rounded-xl border px-3 py-2 text-lg font-extrabold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-900 text-white" : "border-slate-200 bg-slate-50 text-slate-900"
                  }`}
                />

                <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {INSTALLMENT_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => setPayNote(chip)}
                      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                        payNote === chip
                          ? "border-slate-900 bg-slate-900 text-white dark:border-cyan-400 dark:bg-cyan-500/15 dark:text-cyan-300"
                          : isDark
                          ? "border-white/10 bg-white/5 text-slate-400"
                          : "border-slate-200 bg-slate-100 text-slate-600"
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    {(["UPI", "Cash", "Card"] as const).map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setPayMode(pm)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                          payMode === pm
                            ? "border-slate-900 bg-slate-900 text-white dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300"
                            : isDark
                            ? "border-white/10 bg-white/5 text-slate-400"
                            : "border-slate-200 bg-slate-100 text-slate-600"
                        }`}
                      >
                        {pm}
                      </button>
                    ))}
                  </div>
                  <input
                    type="date"
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className={`rounded-lg border px-2 py-1 text-xs outline-none ${
                      isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-bold text-white dark:bg-emerald-500 dark:text-slate-950 disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                  {submitting ? "Saving..." : "Record Installment"}
                </button>
              </form>
            ) : (
              <div className="border-t border-slate-200 pt-3 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                Paid <strong>{formatINR(activeStatus.paidPaise)}</strong> of{" "}
                <strong>{formatINR(activeStatus.totalDuePaise)}</strong>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
