import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Backpack, Download, Megaphone, PlusCircle, Receipt, RotateCcw, Scale, Wallet, X } from "lucide-react";
import { canMemberLogExpenses, canModifyExpense, EXPENSE_UNLOCK_DATE, getLocalDateStr, isAdminMember } from "./lib/access";
import { AddExpenseTab } from "./components/AddExpenseTab";
import { Header } from "./components/Header";
import { WhoAreYouModal } from "./components/WhoAreYouModal";
import { DEFAULT_PACKAGE_TIERS, DEFAULT_TRIP_META } from "./lib/constants";
import { formatINR } from "./lib/currency";
import {
  addCollectionPayment,
  addKittyContribution,
  addSettlement,
  makeDocId,
  recordUnifiedSettlementBatch,
  removeCollectionPayment,
  removeExpense,
  removeKittyContribution,
  removeSettlement,
  resetMemberPin,
  saveTripMeta,
  subscribeTripStore,
  updateMemberInMeta,
  updateSharedGearInMeta,
  upsertExpense,
  type TripStoreSnapshot
} from "./lib/firebase";
import { allocateUnifiedSettlement, computeMemberBalances, computeTripCollections, simplifyDebts } from "./lib/settlement";
import type { ActiveTab, ExpenseDoc, PaymentMode, SettlementDoc, TripCollectionDoc, TripMetaDoc } from "./types/trip";

const BalancesTab = lazy(() =>
  import("./components/BalancesTab").then((m) => ({ default: m.BalancesTab }))
);
const TripPoolTab = lazy(() =>
  import("./components/TripPoolTab").then((m) => ({ default: m.TripPoolTab }))
);
const ActivityTab = lazy(() =>
  import("./components/ActivityTab").then((m) => ({ default: m.ActivityTab }))
);
const TripKitTab = lazy(() =>
  import("./components/TripKitTab").then((m) => ({ default: m.TripKitTab }))
);
const SettingsDrawer = lazy(() =>
  import("./components/SettingsDrawer").then((m) => ({ default: m.SettingsDrawer }))
);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const LS_USER_KEY = "spiti_current_user_v1";
const LS_THEME_KEY = "spiti_theme_v1";

export function App() {
  const [store, setStore] = useState<TripStoreSnapshot>({
    meta: DEFAULT_TRIP_META,
    expenses: [],
    settlements: [],
    kitty: [],
    collections: [],
    syncStatus: "syncing",
    cloudLoaded: false,
    pendingCount: 0,
    quotaReads: 0,
    quotaWrites: 0
  });

  const [activeTab, setActiveTab] = useState<ActiveTab>("add");
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    return localStorage.getItem(LS_USER_KEY) || "";
  });
  const [showUserModal, setShowUserModal] = useState<boolean>(() => !localStorage.getItem(LS_USER_KEY));
  const [showSettings, setShowSettings] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseDoc | null>(null);
  const [repeatingExpense, setRepeatingExpense] = useState<ExpenseDoc | null>(null);
  const [ledgerPayerFilter, setLedgerPayerFilter] = useState<string>("all");
  const [undoExpense, setUndoExpense] = useState<ExpenseDoc | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    return (localStorage.getItem(LS_THEME_KEY) || "dark") === "dark";
  });
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstall, setDismissedInstall] = useState<boolean>(() => {
    const isStandalone = window.matchMedia?.("(display-mode: standalone)")?.matches;
    return Boolean(isStandalone || localStorage.getItem("spiti_install_dismissed_v1"));
  });

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", onBeforeInstall);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
    localStorage.setItem(LS_THEME_KEY, isDark ? "dark" : "light");
  }, [isDark]);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    let mounted = true;

    subscribeTripStore((snap) => {
      if (mounted) setStore(snap);
    }).then((fn) => {
      if (mounted) unsub = fn;
      else fn();
    });

    const handleOnline = () => {
      setStore((prev) => ({
        ...prev,
        syncStatus: prev.pendingCount > 0 ? "syncing" : "online-synced"
      }));
    };
    const handleOffline = () => {
      setStore((prev) => ({ ...prev, syncStatus: "offline-saved" }));
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      mounted = false;
      unsub?.();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const members = store.meta.members;
  const activeMember = useMemo(
    () => members.find((m) => m.id === currentUserId) ?? members[0],
    [members, currentUserId]
  );

  const isPreTrip = getLocalDateStr() < EXPENSE_UNLOCK_DATE;
  const isAdmin = isAdminMember(activeMember);
  const canLog = canMemberLogExpenses(activeMember);

  // Memoized financial & settlement engine (0 Firestore reads on tab switch)
  const balanceSummary = useMemo(
    () => computeMemberBalances(members, store.expenses, store.settlements, store.kitty),
    [members, store.expenses, store.settlements, store.kitty]
  );

  const simplifiedTransfers = useMemo(
    () => simplifyDebts(balanceSummary.balances),
    [balanceSummary.balances]
  );

  const poolSummary = useMemo(() => {
    const tiers = {
      ...DEFAULT_PACKAGE_TIERS,
      ...(store.meta.packageTiers ?? {})
    };
    return computeTripCollections(members, tiers, store.collections);
  }, [members, store.meta.packageTiers, store.collections]);

  const cashSpentPaise = useMemo(
    () =>
      store.expenses
        .filter((e) => e.splitMode !== "personal" && e.paymentMode === "Cash")
        .reduce((s, e) => s + e.amountPaise, 0),
    [store.expenses]
  );

  function showToast(msg: string) {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 2600);
  }

  function handleSelectUser(memberId: string) {
    setCurrentUserId(memberId);
    localStorage.setItem(LS_USER_KEY, memberId);
    setShowUserModal(false);
  }

  async function handleSetMemberPin(memberId: string, pinHash: string, adminPinEnc: string) {
    const nextMeta = await updateMemberInMeta(memberId, {
      pinHash,
      adminPinEnc,
      mustChangePin: false
    });
    setStore((prev) => ({ ...prev, meta: nextMeta }));
    showToast("Personal 4-digit PIN saved");
  }

  async function handleSaveExpense(
    data: Omit<ExpenseDoc, "id" | "docType" | "createdAt" | "updatedAt">,
    editId?: string
  ) {
    if (!canLog) {
      showToast("Expense logging unlocks 5 Feb 2027");
      return;
    }
    if (editId) {
      const existing = store.expenses.find((e) => e.id === editId);
      if (existing && !canModifyExpense(existing, activeMember)) {
        showToast("Only the creator can edit this expense");
        return;
      }
    }
    const now = new Date().toISOString();
    const doc: ExpenseDoc = {
      ...data,
      id: editId ?? makeDocId("exp"),
      docType: "expense",
      createdAt: editingExpense?.createdAt ?? now,
      updatedAt: now
    };
    await upsertExpense(doc);
    setEditingExpense(null);
    showToast(editId ? "Expense updated" : `Saved ${formatINR(doc.amountPaise)}`);
    if (editId) setActiveTab("activity");
  }

  async function handleDeleteExpense(exp: ExpenseDoc) {
    if (!canModifyExpense(exp, activeMember)) {
      showToast("Only the creator can delete this expense");
      return;
    }
    await removeExpense(exp.id);
    setUndoExpense(exp);
    setTimeout(() => {
      setUndoExpense((cur) => (cur?.id === exp.id ? null : cur));
    }, 6000);
  }

  async function handleUndoDelete() {
    if (!undoExpense) return;
    const restored = undoExpense;
    setUndoExpense(null);
    await upsertExpense(restored);
    showToast("Expense restored");
  }

  async function handleRecordSettlement(params: {
    fromMemberId: string;
    toMemberId: string;
    amountPaise: number;
    paymentMode: PaymentMode;
    includePoolDues?: boolean;
    note?: string;
  }) {
    const now = new Date().toISOString();
    const today = now.slice(0, 10);

    if (params.includePoolDues) {
      const { poolCollectionPaise, tripSettlementPaise } = allocateUnifiedSettlement({
        fromMemberId: params.fromMemberId,
        toMemberId: params.toMemberId,
        amountPaise: params.amountPaise,
        poolStatuses: poolSummary.statuses,
        organizerId: "m1"
      });
      const collectionEntry: TripCollectionDoc | undefined =
        poolCollectionPaise > 0
          ? {
              id: makeDocId("col"),
              docType: "collection",
              memberId: params.fromMemberId,
              amountPaise: poolCollectionPaise,
              paymentMode: params.paymentMode,
              note: "Settled via Unified Balances",
              date: today,
              createdAt: now,
              updatedAt: now
            }
          : undefined;
      const settlementEntry: SettlementDoc | undefined =
        tripSettlementPaise > 0
          ? {
              id: makeDocId("stl"),
              docType: "settlement",
              fromMemberId: params.fromMemberId,
              toMemberId: params.toMemberId,
              amountPaise: tripSettlementPaise,
              paymentMode: params.paymentMode,
              loggedBy: activeMember.id,
              note: params.note,
              date: today,
              createdAt: now,
              updatedAt: now
            }
          : undefined;
      setStore((prev) => ({
        ...prev,
        collections: collectionEntry ? [collectionEntry, ...prev.collections] : prev.collections,
        settlements: settlementEntry ? [settlementEntry, ...prev.settlements] : prev.settlements
      }));
      await recordUnifiedSettlementBatch({ collectionEntry, settlementEntry });
      showToast(`Settled ${formatINR(params.amountPaise)}`);
      return;
    }

    await addSettlement({
      id: makeDocId("stl"),
      docType: "settlement",
      fromMemberId: params.fromMemberId,
      toMemberId: params.toMemberId,
      amountPaise: params.amountPaise,
      paymentMode: params.paymentMode,
      loggedBy: activeMember.id,
      note: params.note,
      date: today,
      createdAt: now,
      updatedAt: now
    });
    showToast(`Recorded ${formatINR(params.amountPaise)} settlement`);
  }

  async function handleResetMemberPin(memberId: string) {
    const nextMeta = await resetMemberPin(memberId);
    setStore((prev) => ({ ...prev, meta: nextMeta }));
    const name = nextMeta.members.find((m) => m.id === memberId)?.name ?? memberId;
    showToast(`${name}'s PIN reset to 1234`);
  }

  async function handleUpdateMember(memberId: string, patch: Partial<import("./types/trip").Member>) {
    const nextMeta = await updateMemberInMeta(memberId, patch);
    setStore((prev) => ({ ...prev, meta: nextMeta }));
    showToast("Updated");
  }

  async function handleSaveMeta(nextMeta: TripMetaDoc, options?: { replaceAllPins?: boolean }) {
    setStore((prev) => ({ ...prev, meta: nextMeta }));
    await saveTripMeta(nextMeta, options);
    showToast("Trip settings saved");
  }

  async function handleAddKitty(memberId: string, amountPaise: number, note?: string) {
    const now = new Date().toISOString();
    await addKittyContribution({
      id: makeDocId("kit"),
      docType: "kitty",
      memberId,
      amountPaise,
      note,
      date: now.slice(0, 10),
      createdAt: now,
      updatedAt: now
    });
    showToast(`Added ${formatINR(amountPaise)} to Kitty`);
  }

  async function handleAddCollection(params: {
    memberId: string;
    amountPaise: number;
    paymentMode: PaymentMode;
    note?: string;
    date: string;
  }) {
    const now = new Date().toISOString();
    const doc: TripCollectionDoc = {
      id: makeDocId("col"),
      docType: "collection",
      ...params,
      createdAt: now,
      updatedAt: now
    };
    setStore((prev) => ({ ...prev, collections: [doc, ...prev.collections] }));
    await addCollectionPayment(doc);
    showToast(`Recorded ${formatINR(params.amountPaise)} part payment`);
  }

  async function handleDeleteCollection(id: string) {
    setStore((prev) => ({
      ...prev,
      collections: prev.collections.filter((c) => c.id !== id)
    }));
    await removeCollectionPayment(id);
    showToast("Installment removed");
  }

  const navItems: Array<{ id: ActiveTab; label: string; Icon: typeof PlusCircle }> = [
    { id: "add", label: "Add", Icon: PlusCircle },
    { id: "pool", label: "Pool", Icon: Wallet },
    { id: "balances", label: "Balances", Icon: Scale },
    { id: "activity", label: "Activity", Icon: Receipt },
    { id: "tripkit", label: "Trip Kit", Icon: Backpack }
  ];

  return (
    <div
      className={`min-h-screen transition-colors ${
        isDark
          ? "bg-[#060a12] bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.12),_transparent_55%)] text-slate-100"
          : "bg-[#f7f8fa] text-slate-900"
      }`}
    >
      <Header
        tripName={store.meta.tripName}
        currentUser={activeMember}
        syncStatus={store.syncStatus}
        pendingCount={store.pendingCount}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        onOpenUserSwitcher={() => setShowUserModal(true)}
        onOpenSettings={() => setShowSettings(true)}
      />

      {isPreTrip && (
        <div
          className={`border-b px-3 py-1.5 text-center text-[11px] font-medium ${
            !canLog
              ? isDark
                ? "border-amber-500/20 bg-amber-500/10 text-amber-200"
                : "border-amber-200 bg-amber-50 text-amber-900"
              : isDark
              ? "border-cyan-500/20 bg-cyan-500/10 text-cyan-200"
              : "border-slate-200 bg-slate-100 text-slate-700"
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Megaphone className="h-3.5 w-3.5 shrink-0" />
            {isAdmin
              ? "Pre-Trip Admin Mode • Only Gaurav can log/edit entries until 5 Feb 2027"
              : "Pre-Trip Mode • Expense logging opens for everyone on 5 Feb 2027 (Admin: Gaurav)"}
          </span>
        </div>
      )}

      <main className="mx-auto max-w-3xl px-3 pt-3 pb-24 sm:px-4">
        {!dismissedInstall && installPrompt && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2 text-xs text-cyan-200">
            <span className="font-medium">Install Spiti Ledger for offline mountain use</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  await installPrompt.prompt();
                  setInstallPrompt(null);
                  setDismissedInstall(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950"
              >
                <Download className="h-3 w-3" /> Install
              </button>
              <button
                type="button"
                onClick={() => {
                  localStorage.setItem("spiti_install_dismissed_v1", "1");
                  setDismissedInstall(true);
                }}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <Suspense
          fallback={
            <div className="py-12 text-center text-xs text-slate-400">Loading view...</div>
          }
        >
        {activeTab === "add" && (
          <AddExpenseTab
            members={members}
            currentUserId={activeMember.id}
            kittyRemainingPaise={balanceSummary.kittyRemainingPaise}
            editingExpense={editingExpense}
            repeatingExpense={repeatingExpense}
            canEdit={canLog}
            isDark={isDark}
            onSave={handleSaveExpense}
            onCancelEdit={() => setEditingExpense(null)}
            onClearRepeat={() => setRepeatingExpense(null)}
          />
        )}

        {activeTab === "balances" && (
          <BalancesTab
            members={members}
            currentUser={activeMember}
            balances={balanceSummary.balances}
            transfers={simplifiedTransfers}
            poolStatuses={poolSummary.statuses}
            settlements={store.settlements}
            totalGroupSpendPaise={balanceSummary.totalGroupSpendPaise}
            cashSpentPaise={cashSpentPaise}
            kittyRemainingPaise={balanceSummary.kittyRemainingPaise}
            kittyTotalInPaise={balanceSummary.kittyTotalInPaise}
            canEdit={canLog}
            isDark={isDark}
            onInspectMember={(memberId) => {
              setLedgerPayerFilter(memberId);
              setActiveTab("activity");
            }}
            onRecordSettlement={handleRecordSettlement}
            onDeleteSettlement={removeSettlement}
          />
        )}

        {activeTab === "pool" && (
          <TripPoolTab
            meta={store.meta}
            collections={store.collections}
            canEdit={canLog}
            isDark={isDark}
            onSaveMeta={handleSaveMeta}
            onUpdateMember={handleUpdateMember}
            onAddCollection={handleAddCollection}
            onDeleteCollection={handleDeleteCollection}
          />
        )}

        {activeTab === "activity" && (
          <ActivityTab
            members={members}
            currentUser={activeMember}
            expenses={store.expenses}
            balances={balanceSummary.balances}
            totalGroupSpendPaise={balanceSummary.totalGroupSpendPaise}
            poolTotalPaise={poolSummary.totalExpectedPaise}
            budgetPaise={store.meta.budgetPaise}
            initialPayerFilter={ledgerPayerFilter}
            canEdit={canLog}
            isDark={isDark}
            onEditExpense={(exp) => {
              if (!canModifyExpense(exp, activeMember)) {
                showToast("Only the creator can edit this expense");
                return;
              }
              setEditingExpense(exp);
              setActiveTab("add");
            }}
            onRepeatExpense={(exp) => {
              setRepeatingExpense(exp);
              setEditingExpense(null);
              setActiveTab("add");
            }}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === "tripkit" && (
          <TripKitTab
            members={members}
            currentUserId={activeMember.id}
            currentUserName={activeMember.name}
            sharedGear={store.meta.sharedGear}
            onToggleSharedGear={async (gearId, memberId) => {
              const nextMeta = await updateSharedGearInMeta(gearId, memberId);
              setStore((prev) => ({ ...prev, meta: nextMeta }));
            }}
            isDark={isDark}
          />
        )}
        </Suspense>
      </main>

      {/* Undo / Status Toast */}
      {(undoExpense || toastMsg) && (
        <div className="fixed bottom-20 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xl">
          {undoExpense ? (
            <>
              <span>Deleted {undoExpense.title}</span>
              <button
                type="button"
                onClick={handleUndoDelete}
                className="inline-flex items-center gap-1 text-cyan-400 hover:underline"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Undo
              </button>
            </>
          ) : (
            <span>{toastMsg}</span>
          )}
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation */}
      <nav
        className={`fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-xl ${
          isDark
            ? "border-slate-800/80 bg-[#070b14]/90"
            : "border-slate-200 bg-white/90"
        }`}
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5 pb-[env(safe-area-inset-bottom)]">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                  active
                    ? isDark
                      ? "text-cyan-400"
                      : "text-slate-950"
                    : isDark
                    ? "text-slate-400 hover:text-slate-200"
                    : "text-slate-400 hover:text-slate-800"
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? "stroke-[2.4]" : ""}`} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <WhoAreYouModal
        open={showUserModal}
        members={members}
        currentUserId={activeMember.id}
        cloudLoaded={store.cloudLoaded || store.syncStatus === "offline-saved" || store.syncStatus === "local-only"}
        isDark={isDark}
        onSelect={handleSelectUser}
        onSetMemberPin={handleSetMemberPin}
        onClose={() => setShowUserModal(false)}
        canDismiss={Boolean(currentUserId)}
      />

      <Suspense fallback={null}>
        <SettingsDrawer
          open={showSettings}
          meta={store.meta}
          currentUser={activeMember}
          kitty={store.kitty}
          kittyTotalInPaise={balanceSummary.kittyTotalInPaise}
          kittySpentPaise={balanceSummary.kittySpentPaise}
          kittyRemainingPaise={balanceSummary.kittyRemainingPaise}
          quotaReads={store.quotaReads}
          quotaWrites={store.quotaWrites}
          isDark={isDark}
          onClose={() => setShowSettings(false)}
          onSaveMeta={handleSaveMeta}
          onResetMemberPin={handleResetMemberPin}
          onAddKitty={handleAddKitty}
          onDeleteKitty={removeKittyContribution}
        />
      </Suspense>
    </div>
  );
}

export default App;
