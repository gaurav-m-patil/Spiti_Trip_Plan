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
    groupReturnTicketPaise: meta.packageTiers?.groupReturnTicketPaise ?? DEFAULT_PACKAGE_TIERS.groupReturnTicketPaise ?? 0
  };

  const summary = useMemo(
    () => computeTripCollections(meta.members, packageTiers, collections),
    [meta.members, packageTiers, collections]
  );

  const memberMap = useMemo(
    () => new Map(meta.members.map((m) => [m.id, m])),
    [meta.members]
  );

  // Common Group Tickets editor
  const [editingGroupTickets, setEditingGroupTickets] = useState(false);
  const [groupGoingInput, setGroupGoingInput] = useState(
    String((packageTiers.groupGoingTicketPaise ?? 0) / 100)
  );
  const [groupReturnInput, setGroupReturnInput] = useState(
    String((packageTiers.groupReturnTicketPaise ?? 0) / 100)
  );

  // Tier & GST settings editor
  const [editingTiers, setEditingTiers] = useState(false);
  const [twoSharingInput, setTwoSharingInput] = useState(String(packageTiers.twoSharingPaise / 100));
  const [threeSharingInput, setThreeSharingInput] = useState(String(packageTiers.threeSharingPaise / 100));
  const [gstInput, setGstInput] = useState(String(packageTiers.gstPercent));

  // Member tier & Going/Return ticket editor modal
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [memberTier, setMemberTier] = useState<SharingTier>("3-sharing");
  const [memberCustomPkg, setMemberCustomPkg] = useState("");
  const [goingTicketInput, setGoingTicketInput] = useState("");
  const [returnTicketInput, setReturnTicketInput] = useState("");
  const [applyTicketsToAll, setApplyTicketsToAll] = useState(false);

  // Add part-by-part lumpsum payment modal
  const [payModalMemberId, setPayModalMemberId] = useState<string | null>(null);
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payMode, setPayMode] = useState<PaymentMode>("UPI");
  const [payNote, setPayNote] = useState("Lumpsum Part 1");
  const [payDate, setPayDate] = useState(todayStr);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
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

  function openMemberConfig(m: Member) {
    setEditingMember(m);
    setMemberTier(m.sharingTier ?? "3-sharing");
    setMemberCustomPkg(String((m.customPackagePaise ?? 0) / 100));
    setGoingTicketInput(String((m.goingTicketPaise ?? m.ticketPaise ?? 0) / 100));
    setReturnTicketInput(String((m.returnTicketPaise ?? 0) / 100));
    setApplyTicketsToAll(false);
  }

  async function saveMemberConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMember) return;
    const goingPaise = Math.max(0, toPaise(parseFloat(goingTicketInput) || 0));
    const returnPaise = Math.max(0, toPaise(parseFloat(returnTicketInput) || 0));

    const nextMembers = meta.members.map((m) => {
      if (m.id === editingMember.id) {
        return {
          ...m,
          sharingTier: memberTier,
          customPackagePaise:
            memberTier === "custom" ? Math.max(0, toPaise(parseFloat(memberCustomPkg) || 0)) : m.customPackagePaise,
          goingTicketPaise: goingPaise,
          returnTicketPaise: returnPaise
        };
      }
      if (applyTicketsToAll) {
        return {
          ...m,
          goingTicketPaise: goingPaise,
          returnTicketPaise: returnPaise
        };
      }
      return m;
    });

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
      `Lumpsum Collected: ${formatINR(summary.totalCollectedPaise)} | Pending: ${formatINR(summary.totalPendingPaise)}`,
      ""
    ];
    for (const st of summary.statuses) {
      const statusText =
        st.remainingPaise <= 0 ? "✅ Full Paid" : `Pending ${formatINR(st.remainingPaise)}`;
      lines.push(
        `• ${st.member.name} (${st.sharingTier}): Paid ${formatINR(st.paidPaise)} / ${formatINR(st.totalDuePaise)} — ${statusText}`
      );
    }
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="space-y-4 pb-4">
      {/* Grand Collection Summary */}
      <div className={`rounded-2xl border p-4 ${cardBg}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold">Trip Pool & Bookings</h2>
            <p className={`text-[11px] ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Package ({packageTiers.gstPercent}% GST) + Going/Return Tickets
            </p>
          </div>
          <button
            type="button"
            onClick={copyCollectionSummary}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
              copied
                ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                : isDark
                ? "border-slate-700 bg-slate-800 text-slate-200"
                : "border-slate-200 bg-slate-100 text-slate-800"
            }`}
          >
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied!" : "Reminder"}
          </button>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className={`rounded-xl border p-2 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-slate-400">Grand Total</div>
            <div className="text-sm font-extrabold tabular-nums">{formatINR(summary.totalExpectedPaise)}</div>
          </div>
          <div className={`rounded-xl border p-2 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-emerald-400">Collected</div>
            <div className="text-sm font-extrabold tabular-nums text-emerald-400">
              {formatINR(summary.totalCollectedPaise)}
            </div>
          </div>
          <div className={`rounded-xl border p-2 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
            <div className="text-[10px] text-amber-400">Pending</div>
            <div className="text-sm font-extrabold tabular-nums text-amber-400">
              {formatINR(summary.totalPendingPaise)}
            </div>
          </div>
        </div>

        <div className={`mt-3 h-2 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all"
            style={{ width: `${overallPct}%` }}
          />
        </div>
      </div>

      {/* Organizer Pool: Lumpsum - Tickets = Available for Package */}
      <div className={`rounded-2xl border p-3.5 ${isDark ? "border-emerald-500/25 bg-emerald-500/5" : "border-emerald-200 bg-emerald-50/50"}`}>
        <div className="mb-2 flex items-center justify-between text-xs">
          <span className="flex items-center gap-1.5 font-bold text-emerald-400">
            <Wallet className="h-4 w-4" /> Organizer Pool (Tickets Subtracted)
          </span>
          <span className="font-bold tabular-nums text-emerald-400">
            {formatINR(summary.netAfterTicketsPaise)} for Pkg
          </span>
        </div>
        <div className={`space-y-1 text-[11px] tabular-nums ${isDark ? "text-slate-300" : "text-slate-700"}`}>
          <div className="flex justify-between">
            <span>Lumpsum Collected from Friends</span>
            <span className="font-semibold">{formatINR(summary.totalCollectedPaise)}</span>
          </div>
          <div className="flex justify-between text-amber-400">
            <span>− Going Tickets ({formatINR(summary.totalGoingTicketsPaise)}) + Return ({formatINR(summary.totalReturnTicketsPaise)})</span>
            <span className="font-semibold">−{formatINR(summary.totalTicketsPaise)}</span>
          </div>
          <div className={`flex justify-between border-t pt-1 font-bold ${isDark ? "border-slate-800" : "border-emerald-200"}`}>
            <span>= Cash Left for Package (Target: {formatINR(summary.totalPackageWithGstPaise)})</span>
            <span className={summary.netAfterTicketsPaise >= summary.totalPackageWithGstPaise ? "text-emerald-400" : "text-cyan-400"}>
              {formatINR(summary.netAfterTicketsPaise)}
            </span>
          </div>
        </div>
      </div>

      {/* Common Group Tickets (Split ÷ N) */}
      <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Ticket className="h-4 w-4 text-amber-400" />
            <span>Common Tickets (Split ÷ {meta.members.length}, No GST)</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setGroupGoingInput(String((packageTiers.groupGoingTicketPaise ?? 0) / 100));
              setGroupReturnInput(String((packageTiers.groupReturnTicketPaise ?? 0) / 100));
              setEditingGroupTickets((v) => !v);
            }}
            className="text-xs font-semibold text-cyan-400 hover:underline"
          >
            {editingGroupTickets ? "Close" : "Edit Tickets"}
          </button>
        </div>

        {!editingGroupTickets ? (
          <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs tabular-nums">
            <div className={`rounded-xl border px-3 py-2 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
              <div className="text-[10px] text-slate-400">Going Ticket Total</div>
              <div className="font-bold text-cyan-300">
                {formatINR(packageTiers.groupGoingTicketPaise ?? 0)}
              </div>
              <div className="text-[10px] text-slate-400">
                {formatINR(Math.round((packageTiers.groupGoingTicketPaise ?? 0) / Math.max(1, meta.members.length)))} / person
              </div>
            </div>
            <div className={`rounded-xl border px-3 py-2 ${isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"}`}>
              <div className="text-[10px] text-slate-400">Return Ticket Total</div>
              {(packageTiers.groupReturnTicketPaise ?? 0) > 0 ? (
                <>
                  <div className="font-bold text-emerald-300">
                    {formatINR(packageTiers.groupReturnTicketPaise ?? 0)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {formatINR(Math.round((packageTiers.groupReturnTicketPaise ?? 0) / Math.max(1, meta.members.length)))} / person
                  </div>
                </>
              ) : (
                <div className="mt-0.5 text-[11px] font-semibold text-amber-400">
                  Not booked yet
                </div>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={saveGroupTickets} className="mt-2.5 grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-semibold uppercase text-slate-400">Going Total (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="7850"
                value={groupGoingInput}
                onChange={(e) => setGroupGoingInput(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-slate-400">Return Total (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                placeholder="0 (not booked)"
                value={groupReturnInput}
                onChange={(e) => setGroupReturnInput(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <button
              type="submit"
              className="col-span-2 rounded-lg bg-cyan-500 py-1.5 text-xs font-bold text-slate-950"
            >
              Save & Split Across {meta.members.length} Travelers
            </button>
          </form>
        )}
      </div>

      {/* Package & 5% GST Breakdown */}
      <div className={`rounded-2xl border p-3.5 ${cardBg}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold">
            <Users className="h-4 w-4 text-cyan-400" />
            <span>Package & {packageTiers.gstPercent}% GST Breakdown</span>
          </div>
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
            {editingTiers ? "Close" : "Edit Rates"}
          </button>
        </div>

        {!editingTiers ? (
          <div className={`mt-2.5 space-y-1 text-xs tabular-nums ${isDark ? "text-slate-300" : "text-slate-700"}`}>
            {summary.threeSharingCount > 0 && (
              <div className="flex justify-between">
                <span>Triple Sharing ({formatINR(packageTiers.threeSharingPaise)} × {summary.threeSharingCount})</span>
                <span className="font-semibold">{formatINR(packageTiers.threeSharingPaise * summary.threeSharingCount)}</span>
              </div>
            )}
            {summary.twoSharingCount > 0 && (
              <div className="flex justify-between">
                <span>Double Sharing ({formatINR(packageTiers.twoSharingPaise)} × {summary.twoSharingCount})</span>
                <span className="font-semibold">{formatINR(packageTiers.twoSharingPaise * summary.twoSharingCount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-400">
              <span>GST @ {packageTiers.gstPercent}% (Package only, excl. tickets)</span>
              <span className="font-semibold">{formatINR(summary.totalGstPaise)}</span>
            </div>
            <div className={`flex justify-between border-t pt-1 font-bold ${isDark ? "border-slate-800 text-cyan-300" : "border-slate-200 text-cyan-700"}`}>
              <span>Total Package Cost</span>
              <span>{formatINR(summary.totalPackageWithGstPaise)}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={saveTiers} className="mt-2.5 grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] font-semibold uppercase text-slate-400">2-Sharing (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                value={twoSharingInput}
                onChange={(e) => setTwoSharingInput(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-slate-400">3-Sharing (₹)</label>
              <input
                type="number"
                inputMode="decimal"
                value={threeSharingInput}
                onChange={(e) => setThreeSharingInput(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold uppercase text-slate-400">GST %</label>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={gstInput}
                onChange={(e) => setGstInput(e.target.value)}
                className={`mt-1 w-full rounded-lg border px-2 py-1.5 text-xs font-bold tabular-nums outline-none ${
                  isDark ? "border-slate-800 bg-slate-950" : "border-slate-200 bg-white"
                }`}
              />
            </div>
            <button
              type="submit"
              className="col-span-3 rounded-lg bg-cyan-500 py-1.5 text-xs font-bold text-slate-950"
            >
              Save Package & GST Rates
            </button>
          </form>
        )}
      </div>

      {/* Per-Traveler Collection Cards */}
      <div className="space-y-2.5">
        {summary.statuses.map((st) => {
          const pct = st.totalDuePaise > 0 ? Math.min(100, (st.paidPaise / st.totalDuePaise) * 100) : 0;
          const settled = st.remainingPaise <= 0 && st.totalDuePaise > 0;
          return (
            <div key={st.member.id} className={`rounded-2xl border p-3.5 ${cardBg}`}>
              <div className="flex items-start justify-between gap-2">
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
                      <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold capitalize text-cyan-300">
                        {st.sharingTier}
                      </span>
                    </div>
                    <div className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                      <span>Pkg+GST: {formatINR(st.packageWithGstPaise)}</span>
                      <span className="inline-flex items-center gap-0.5">
                        <Ticket className="h-3 w-3" /> Go: {formatINR(st.goingTicketPaise)} • Ret: {formatINR(st.returnTicketPaise)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  {settled ? (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Full Paid
                    </span>
                  ) : (
                    <div>
                      <div className="text-sm font-extrabold tabular-nums text-amber-400">
                        {formatINR(st.remainingPaise)}
                      </div>
                      <div className="text-[10px] text-slate-400">remaining</div>
                    </div>
                  )}
                </div>
              </div>

              <div className={`mt-2.5 h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
                <div
                  className={`h-full rounded-full ${settled ? "bg-emerald-400" : "bg-cyan-400"}`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                <span className={`tabular-nums text-[11px] ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                  Paid <strong className={isDark ? "text-slate-200" : "text-slate-900"}>{formatINR(st.paidPaise)}</strong> of {formatINR(st.totalDuePaise)}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openMemberConfig(st.member)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                      isDark ? "border-slate-700 bg-slate-800 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
                    }`}
                  >
                    <Edit3 className="h-3 w-3" /> Tier/Tickets
                  </button>
                  <button
                    type="button"
                    onClick={() => openPayModal(st.member.id, st.remainingPaise)}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 active:scale-95"
                  >
                    <Plus className="h-3 w-3" /> Add Part
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Part-by-Part Lumpsum History */}
      {collections.length > 0 && (
        <div className={`rounded-2xl border p-4 ${cardBg}`}>
          <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
            Part-by-Part Lumpsum Payments ({collections.length})
          </h3>
          <div className="space-y-2">
            {collections.map((c) => {
              const name = memberMap.get(c.memberId)?.name ?? c.memberId;
              return (
                <div
                  key={c.id}
                  className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                    isDark ? "border-slate-800 bg-slate-950/50" : "border-slate-200 bg-slate-50"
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
                    <button
                      type="button"
                      onClick={() => onDeleteCollection(c.id)}
                      aria-label="Delete installment"
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Edit Member Sharing Tier & Going/Return Tickets */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setEditingMember(null)}
        >
          <form
            onSubmit={saveMemberConfig}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">{editingMember.name} • Tier & Tickets</h3>
              <button type="button" onClick={() => setEditingMember(null)} className="text-slate-400">
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block text-[11px] font-semibold uppercase text-slate-400">Room Sharing</label>
            <div className="mt-1.5 grid grid-cols-3 gap-1.5">
              {(["2-sharing", "3-sharing", "custom"] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setMemberTier(tier)}
                  className={`rounded-xl border py-2 text-xs font-semibold capitalize ${
                    memberTier === tier
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-300"
                      : isDark
                      ? "border-slate-800 bg-slate-900 text-slate-400"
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
                    isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-400">Going Ticket (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={goingTicketInput}
                  onChange={(e) => setGoingTicketInput(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                    isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold uppercase text-slate-400">Return Ticket (₹)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  value={returnTicketInput}
                  onChange={(e) => setReturnTicketInput(e.target.value)}
                  className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm font-bold tabular-nums outline-none ${
                    isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
                  }`}
                />
              </div>
            </div>

            <label className="mt-3 flex items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={applyTicketsToAll}
                onChange={(e) => setApplyTicketsToAll(e.target.checked)}
                className="h-4 w-4 accent-cyan-400"
              />
              Apply these Going & Return ticket prices to all travelers
            </label>

            <button
              type="submit"
              className="mt-4 w-full rounded-xl bg-cyan-500 py-2.5 text-sm font-bold text-slate-950"
            >
              Save Tier & Tickets
            </button>
          </form>
        </div>
      )}

      {/* Modal: Record Part-by-Part Lumpsum Payment */}
      {payModalMemberId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
          onClick={() => setPayModalMemberId(null)}
        >
          <form
            onSubmit={submitInstallment}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl ${
              isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-white text-slate-900"
            }`}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold">
                Add Lumpsum Part • {memberMap.get(payModalMemberId)?.name}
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
                isDark ? "border-slate-800 bg-slate-900 text-white" : "border-slate-200 bg-slate-50"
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
                      ? "border-slate-800 bg-slate-900 text-slate-400"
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
                isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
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
                        ? "border-slate-800 bg-slate-900 text-slate-400"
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
                  isDark ? "border-slate-800 bg-slate-900" : "border-slate-200 bg-slate-50"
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
