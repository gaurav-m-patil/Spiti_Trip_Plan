import { useMemo, useState } from "react";
import { CheckCircle2, Copy, Edit3, Plus, Ticket, Trash2, Users, Wallet, X } from "lucide-react";
import { DEFAULT_PACKAGE_TIERS } from "../lib/constants";
import { formatINR, toPaise } from "../lib/currency";
import { computeTripCollections } from "../lib/settlement";
import type {
  Member,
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

export function TripPoolTab({
  meta,
  collections,
  canEdit,
  isDark,
  onSaveMeta,
  onAddCollection,
  onDeleteCollection
}: TripPoolTabProps) {
  const packageTiers: PackageTiersConfig = {
    twoSharingPaise: meta.packageTiers?.twoSharingPaise ?? DEFAULT_PACKAGE_TIERS.twoSharingPaise,
    threeSharingPaise: meta.packageTiers?.threeSharingPaise ?? DEFAULT_PACKAGE_TIERS.threeSharingPaise,
    gstPercent: meta.packageTiers?.gstPercent ?? DEFAULT_PACKAGE_TIERS.gstPercent,
    groupGoingTicketPaise: meta.packageTiers?.groupGoingTicketPaise ?? DEFAULT_PACKAGE_TIERS.groupGoingTicketPaise ?? 0,
    groupReturnTicketPaise: meta.packageTiers?.groupReturnTicketPaise ?? DEFAULT_PACKAGE_TIERS.groupReturnTicketPaise ?? 0,
    commonTicketMemberIds: meta.packageTiers?.commonTicketMemberIds
  };

  const commonTicketCount =
    Array.isArray(packageTiers.commonTicketMemberIds) && packageTiers.commonTicketMemberIds.length > 0
      ? packageTiers.commonTicketMemberIds.filter((id) => meta.members.some((m) => m.id === id)).length
      : meta.members.length;

  const summary = useMemo(
    () => computeTripCollections(meta.members, packageTiers, collections),
    [meta.members, packageTiers, collections]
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
  const [commonTicketIds, setCommonTicketIds] = useState<string[]>(
    packageTiers.commonTicketMemberIds ?? meta.members.map((m) => m.id)
  );

  const [editingTiers, setEditingTiers] = useState(false);
  const [twoSharingInput, setTwoSharingInput] = useState(String(packageTiers.twoSharingPaise / 100));
  const [threeSharingInput, setThreeSharingInput] = useState(String(packageTiers.threeSharingPaise / 100));
  const [gstInput, setGstInput] = useState(String(packageTiers.gstPercent));

  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [memberTier, setMemberTier] = useState<SharingTier>("3-sharing");
  const [memberCustomPkg, setMemberCustomPkg] = useState("");
  const [memberGoingTicket, setMemberGoingTicket] = useState("");
  const [memberReturnTicket, setMemberReturnTicket] = useState("");

  const [payModalMemberId, setPayModalMemberId] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("UPI");
  const [payNote, setPayNote] = useState("Lumpsum Part 1");
  const [payDate, setPayDate] = useState(todayStr);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const glassCard = isDark
    ? "border-white/10 bg-white/[0.03] backdrop-blur-md"
    : "border-slate-200 bg-white shadow-sm";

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
        groupReturnTicketPaise: Math.max(0, toPaise(parseFloat(groupReturnInput) || 0)),
        commonTicketMemberIds: commonTicketIds.length > 0 ? commonTicketIds : meta.members.map((m) => m.id)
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

  function openMemberConfig(m: Member) {
    setEditingMember(m);
    setMemberTier(m.sharingTier ?? "3-sharing");
    setMemberCustomPkg(String((m.customPackagePaise ?? 0) / 100));
    setMemberGoingTicket(String((m.goingTicketPaise ?? 0) / 100));
    setMemberReturnTicket(String((m.returnTicketPaise ?? 0) / 100));
  }

  async function saveMemberConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    const nextMembers = meta.members.map((m) =>
      m.id === editingMember.id
        ? {
            ...m,
            sharingTier: memberTier,
            customPackagePaise:
              memberTier === "custom" ? Math.max(0, toPaise(parseFloat(memberCustomPkg) || 0)) : m.customPackagePaise,
            goingTicketPaise: Math.max(0, toPaise(parseFloat(memberGoingTicket) || 0)),
            returnTicketPaise: Math.max(0, toPaise(parseFloat(memberReturnTicket) || 0))
          }
        : m
    );
    await onSaveMeta({ ...meta, members: nextMembers });
    setEditingMember(null);
  }

  function openPayModal(memberId: string, remainingPaise: number) {
    setPayModalMemberId(memberId);
    setPayAmountInput(remainingPaise > 0 ? String(Math.min(remainingPaise, toPaise(10000)) / 100) : "");
    setPayMode("UPI");
    setPayNote("Lumpsum Part 1");
    setPayDate(todayStr());
  }

  async function submitInstallment(e: React.FormEvent) {
    e.preventDefault();
    if (!payModalMemberId || submitting) return;
    const paise = toPaise(parseFloat(payAmountInput));
    if (paise <= 0) return;
    setSubmitting(true);
    try {
      await onAddCollection({
        memberId: payModalMemberId,
        amountPaise: paise,
        paymentMode: payMode,
        note: payNote.trim() || "Lumpsum",
        date: payDate
      });
      setPayModalMemberId(null);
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

  const groupTicketTotalPaise =
    (packageTiers.groupGoingTicketPaise ?? 0) + (packageTiers.groupReturnTicketPaise ?? 0);
  const perPersonTicketPaise = Math.round(groupTicketTotalPaise / Math.max(1, commonTicketCount));

  return (
    <div className="space-y-3.5 pb-4">
      {/* 1-Glance Hero Card */}
      <div className={`rounded-3xl border p-4 ${isDark ? "border-cyan-500/20 bg-gradient-to-br from-cyan-500/10 via-slate-900/80 to-emerald-500/10" : "border-slate-200 bg-white shadow-xs"}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-cyan-400">
              Trip Collection Overview
            </div>
            <div className="mt-0.5 text-2xl font-black tracking-tight tabular-nums">
              {formatINR(summary.totalExpectedPaise)}
            </div>
          </div>
          <button
            type="button"
            onClick={copyCollectionSummary}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
              copied
                ? "border-emerald-400 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : isDark
                ? "border-white/10 bg-white/5 text-slate-200 hover:border-cyan-400/50"
                : "border-slate-200 bg-slate-50 text-slate-800 hover:border-slate-400"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Share"}
          </button>
        </div>

        <div className={`mt-3 h-2 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800/90" : "bg-slate-100"}`}>
          <div
            className="h-full rounded-full bg-teal-600 dark:bg-gradient-to-r dark:from-cyan-400 dark:to-emerald-400 transition-all"
            style={{ width: `${overallPct}%` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className={`rounded-2xl border px-2 py-2 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] font-medium text-slate-500 dark:text-emerald-400">Collected</div>
            <div className="text-sm font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatINR(summary.totalCollectedPaise)}
            </div>
          </div>
          <div className={`rounded-2xl border px-2 py-2 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] font-medium text-slate-500 dark:text-amber-400">Pending</div>
            <div className="text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
              {formatINR(summary.totalPendingPaise)}
            </div>
          </div>
          <div className={`rounded-2xl border px-2 py-2 ${isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] font-medium text-slate-500 dark:text-cyan-400">For Package</div>
            <div className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-cyan-400">
              {formatINR(Math.max(0, summary.netAfterTicketsPaise))}
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Compact Setup: Package+GST & Common Tickets */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {/* Package + GST */}
        <div className={`rounded-2xl border p-3.5 ${glassCard}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Users className="h-4 w-4 text-cyan-400" /> Package + {packageTiers.gstPercent}% GST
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
                className="text-xs font-semibold text-cyan-400 hover:underline"
              >
                {editingTiers ? "Close" : "Edit"}
              </button>
            )}
          </div>

          {!editingTiers ? (
            <div className="mt-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>2-Sh ({summary.twoSharingCount}) • 3-Sh ({summary.threeSharingCount})</span>
                <span className={isDark ? "text-slate-200" : "text-slate-800"}>
                  {formatINR(summary.totalPackageBasePaise)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>GST @ {packageTiers.gstPercent}% (Pkg only)</span>
                <span className={isDark ? "text-slate-200" : "text-slate-800"}>
                  {formatINR(summary.totalGstPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-1 font-bold text-slate-900 dark:text-cyan-400">
                <span>Package Total</span>
                <span>{formatINR(summary.totalPackageWithGstPaise)}</span>
              </div>
            </div>
          ) : (
            <form onSubmit={saveTiers} className="mt-2.5 grid grid-cols-3 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400">2-Sharing</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={twoSharingInput}
                  onChange={(e) => setTwoSharingInput(e.target.value)}
                  className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">3-Sharing</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={threeSharingInput}
                  onChange={(e) => setThreeSharingInput(e.target.value)}
                  className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">GST %</label>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  value={gstInput}
                  onChange={(e) => setGstInput(e.target.value)}
                  className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <button
                type="submit"
                className="col-span-3 mt-1 rounded-lg bg-cyan-400 py-1.5 text-xs font-bold text-slate-950"
              >
                Save Package Rates
              </button>
            </form>
          )}
        </div>

        {/* Common Tickets (Split ÷ N, No GST) */}
        <div className={`rounded-2xl border p-3.5 ${glassCard}`}>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-bold">
              <Ticket className="h-4 w-4 text-amber-400" /> Common Tickets (÷ {commonTicketCount})
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  setGroupGoingInput(String((packageTiers.groupGoingTicketPaise ?? 0) / 100));
                  setGroupReturnInput(String((packageTiers.groupReturnTicketPaise ?? 0) / 100));
                  setCommonTicketIds(
                    packageTiers.commonTicketMemberIds && packageTiers.commonTicketMemberIds.length > 0
                      ? packageTiers.commonTicketMemberIds
                      : meta.members.map((m) => m.id)
                  );
                  setEditingGroupTickets((v) => !v);
                }}
                className="text-xs font-semibold text-cyan-400 hover:underline"
              >
                {editingGroupTickets ? "Close" : "Edit"}
              </button>
            )}
          </div>

          {!editingGroupTickets ? (
            <div className="mt-2.5 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Going Total</span>
                <span className={isDark ? "text-slate-200" : "text-slate-800"}>
                  {formatINR(packageTiers.groupGoingTicketPaise ?? 0)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Return Total</span>
                <span className={(packageTiers.groupReturnTicketPaise ?? 0) > 0 ? (isDark ? "text-slate-200" : "text-slate-800") : "text-amber-700 dark:text-amber-400"}>
                  {(packageTiers.groupReturnTicketPaise ?? 0) > 0
                    ? formatINR(packageTiers.groupReturnTicketPaise ?? 0)
                    : "Not booked"}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 dark:border-white/10 pt-1 font-bold text-amber-700 dark:text-amber-400">
                <span>Per Person (No GST)</span>
                <span>{formatINR(perPersonTicketPaise)}</span>
              </div>
            </div>
          ) : (
            <form onSubmit={saveGroupTickets} className="mt-2.5 grid grid-cols-2 gap-1.5">
              <div>
                <label className="text-[10px] text-slate-400">Going Total (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={groupGoingInput}
                  onChange={(e) => setGroupGoingInput(e.target.value)}
                  className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Return Total (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={groupReturnInput}
                  onChange={(e) => setGroupReturnInput(e.target.value)}
                  className={`mt-0.5 w-full rounded-lg border px-2 py-1 text-xs font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-950" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div className="col-span-2 flex flex-wrap gap-1 pt-1">
                {meta.members.map((m) => {
                  const inc = commonTicketIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setCommonTicketIds((prev) =>
                          prev.includes(m.id)
                            ? prev.filter((x) => x !== m.id)
                            : [...prev, m.id]
                        )
                      }
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        inc
                          ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "border-slate-300 dark:border-white/10 opacity-45"
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="submit"
                className="col-span-2 mt-1 rounded-lg bg-amber-400 py-1.5 text-xs font-bold text-slate-950"
              >
                Split Across {commonTicketIds.length || meta.members.length}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Organizer Pool Status Bar */}
      {summary.totalTicketsPaise > 0 && (
        <div className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-xs ${isDark ? "border-emerald-500/25 bg-emerald-500/5" : "border-emerald-200 bg-emerald-50"}`}>
          <span className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
            <Wallet className="h-4 w-4" />
            {summary.netAfterTicketsPaise >= 0
              ? `After subtracting ${formatINR(summary.totalTicketsPaise)} tickets:`
              : `Need ${formatINR(Math.abs(summary.netAfterTicketsPaise))} more to cover tickets`}
          </span>
          {summary.netAfterTicketsPaise >= 0 && (
            <span className="font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatINR(summary.netAfterTicketsPaise)} for Pkg
            </span>
          )}
        </div>
      )}

      {/* Per-Traveler Cards (1-Glance Formula) */}
      <div className="space-y-2.5">
        {summary.statuses.map((st) => {
          const pct = st.totalDuePaise > 0 ? Math.min(100, (st.paidPaise / st.totalDuePaise) * 100) : 0;
          const settled = st.remainingPaise <= 0 && st.totalDuePaise > 0;
          return (
            <div key={st.member.id} className={`rounded-2xl border p-3.5 ${glassCard}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-slate-950"
                    style={{ backgroundColor: st.member.color }}
                  >
                    {st.member.initials}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold">{st.member.name}</span>
                      <span className="rounded-full bg-slate-100 text-slate-700 dark:bg-cyan-500/15 dark:text-cyan-300 px-2 py-0.5 text-[10px] font-semibold capitalize">
                        {st.sharingTier}
                      </span>
                    </div>
                    <div className={`mt-0.5 text-[11px] tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      {formatINR(st.packageBasePaise)} + {formatINR(st.gstPaise)} GST + {formatINR(st.ticketsTotalPaise)} Tkt ={" "}
                      <strong className={isDark ? "text-slate-200" : "text-slate-900"}>{formatINR(st.totalDuePaise)}</strong>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {settled ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                    </span>
                  ) : (
                    <>
                      <div className="text-sm font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
                        {formatINR(st.remainingPaise)}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">due</div>
                    </>
                  )}
                </div>
              </div>

              <div className={`mt-2.5 h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-100"}`}>
                <div
                  className={`h-full rounded-full ${settled ? "bg-emerald-600 dark:bg-emerald-400" : "bg-teal-600 dark:bg-cyan-400"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-2 flex items-center justify-between text-xs">
                <span className="tabular-nums text-[11px] text-slate-400">
                  Paid <strong className={isDark ? "text-slate-200" : "text-slate-900"}>{formatINR(st.paidPaise)}</strong>
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openMemberConfig(st.member)}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        isDark ? "border-white/10 bg-white/5 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
                      }`}
                    >
                      <Edit3 className="h-3 w-3" /> Tier/Tkt
                    </button>
                    <button
                      type="button"
                      onClick={() => openPayModal(st.member.id, st.remainingPaise)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 active:scale-95"
                    >
                      <Plus className="h-3 w-3" /> Add Part
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Part-by-Part Lumpsum History */}
      {collections.length > 0 && (
        <div className={`rounded-2xl border p-4 ${glassCard}`}>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Lumpsum Payments ({collections.length})
          </h3>
          <div className="space-y-2">
            {collections.map((c) => {
              const name = memberMap.get(c.memberId)?.name ?? c.memberId;
              return (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    isDark ? "border-white/10 bg-black/25" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-semibold">{name}</span>
                    {c.note && <span className="ml-1.5 text-slate-400">• {c.note}</span>}
                    <div className="text-[10px] text-slate-500">
                      {c.paymentMode} • {c.date}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold tabular-nums text-emerald-400">
                      {formatINR(c.amountPaise)}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onDeleteCollection(c.id)}
                        aria-label="Delete installment"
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
        </div>
      )}

      {/* Modal: Edit Member Sharing Tier */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
          onClick={() => setEditingMember(null)}
        >
          <form
            onSubmit={saveMemberConfig}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl ${
              isDark ? "border-white/10 bg-[#0b1220] text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{editingMember.name} • Tier &amp; Extra Ticket</h3>
              <button type="button" onClick={() => setEditingMember(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(["2-sharing", "3-sharing", "custom"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setMemberTier(tier)}
                  className={`rounded-xl border py-2 text-xs font-semibold capitalize ${
                    memberTier === tier
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                      : isDark
                      ? "border-white/10 bg-white/5 text-slate-400"
                      : "border-slate-200 bg-slate-50 text-slate-600"
                  }`}
                >
                  {tier}
                </button>
              ))}
            </div>

            {memberTier === "custom" && (
              <div className="mt-3">
                <label className="block text-[11px] font-semibold uppercase text-slate-400">Custom Package Base (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={memberCustomPkg}
                  onChange={(e) => setMemberCustomPkg(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-400">Individual Going (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={memberGoingTicket}
                  onChange={(e) => setMemberGoingTicket(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-400">Individual Return (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={memberReturnTicket}
                  onChange={(e) => setMemberReturnTicket(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                    isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
            </div>

            <button
              type="submit"
              className="mt-4 w-full rounded-xl bg-cyan-400 py-2.5 text-sm font-bold text-slate-950"
            >
              Save Tier &amp; Tickets
            </button>
          </form>
        </div>
      )}

      {/* Modal: Record Part-by-Part Lumpsum Payment */}
      {payModalMemberId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-md sm:items-center"
          onClick={() => setPayModalMemberId(null)}
        >
          <form
            onSubmit={submitInstallment}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-3xl border p-5 shadow-2xl ${
              isDark ? "border-white/10 bg-[#0b1220] text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Add Lumpsum • {memberMap.get(payModalMemberId)?.name}
              </h3>
              <button type="button" onClick={() => setPayModalMemberId(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-[11px] font-semibold uppercase text-slate-400">Amount (₹)</label>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="1"
              placeholder="10000"
              value={payAmountInput}
              onChange={(e) => setPayAmountInput(e.target.value)}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-xl font-extrabold tabular-nums outline-none ${
                isDark ? "border-white/10 bg-slate-900 text-white" : "border-slate-200 bg-slate-50"
              }`}
            />

            <div className="mt-2.5 flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {INSTALLMENT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setPayNote(chip)}
                  className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    payNote === chip
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                      : isDark
                      ? "border-white/10 bg-white/5 text-slate-400"
                      : "border-slate-200 bg-slate-100 text-slate-600"
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
              placeholder="Installment note"
              className={`mt-2 w-full rounded-xl border px-3 py-2 text-xs outline-none ${
                isDark ? "border-white/10 bg-slate-900" : "border-slate-200 bg-slate-50"
              }`}
            />

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(["UPI", "Cash", "Card"] as const).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPayMode(pm)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                      payMode === pm
                        ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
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
              className="mt-4 w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 disabled:opacity-50"
            >
              {submitting ? "Saving..." : "Record Installment"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
