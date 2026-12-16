import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, signInAnonymously } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  type Firestore,
  type Unsubscribe
} from "firebase/firestore";
import { COLLECTION_NAME, DEFAULT_PACKAGE_TIERS, DEFAULT_TRIP_META, META_DOC_ID } from "./constants";
import type {
  ExpenseDoc,
  KittyContributionDoc,
  SettlementDoc,
  SyncStatus,
  TripCollectionDoc,
  TripMetaDoc
} from "../types/trip";

const FIREBASE_CONFIG = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || atob("QUl6YVN5RGRwcUFIRlJCQWliN3dYRmczZmcySUNrWFVFZTlIV184"),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "physio-clinic-730a1.firebaseapp.com",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "physio-clinic-730a1",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "physio-clinic-730a1.firebasestorage.app",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "62153353894",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "1:62153353894:web:c4947660badbbb23d66267"
};

const LS_CACHE_KEY = `spiti_${COLLECTION_NAME}_cache_v1`;
const LS_PENDING_KEY = `spiti_${COLLECTION_NAME}_pending_v1`;

export interface TripStoreSnapshot {
  meta: TripMetaDoc;
  expenses: ExpenseDoc[];
  settlements: SettlementDoc[];
  kitty: KittyContributionDoc[];
  collections: TripCollectionDoc[];
  syncStatus: SyncStatus;
  pendingCount: number;
  quotaReads: number;
  quotaWrites: number;
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let quotaReads = 0;
let quotaWrites = 0;
let lastCloudWriteError = false;
let flushingPending = false;
let activeListener: ((snap: TripStoreSnapshot) => void) | null = null;

function getPendingIds(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_PENDING_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function markPendingId(id: string) {
  const set = getPendingIds();
  set.add(id);
  try {
    localStorage.setItem(LS_PENDING_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore
  }
}

function clearPendingId(id: string) {
  const set = getPendingIds();
  if (set.has(id)) {
    set.delete(id);
    try {
      localStorage.setItem(LS_PENDING_KEY, JSON.stringify(Array.from(set)));
    } catch {
      // Ignore
    }
  }
  lastCloudWriteError = false;
}

export function makeDocId(prefix: "exp" | "stl" | "kit" | "col"): string {
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `${prefix}_${Date.now()}_${rand}`;
}

function normalizeMeta(raw: unknown): TripMetaDoc {
  const data = (raw && typeof raw === "object" ? raw : {}) as Partial<TripMetaDoc>;
  return {
    ...DEFAULT_TRIP_META,
    ...data,
    id: "trip_meta",
    docType: "meta",
    members:
      Array.isArray(data.members) && data.members.length > 0
        ? data.members
        : DEFAULT_TRIP_META.members,
    packageTiers: {
      ...DEFAULT_PACKAGE_TIERS,
      ...(data.packageTiers && typeof data.packageTiers === "object" ? data.packageTiers : {})
    },
    locations:
      Array.isArray(data.locations) && data.locations.length > 0
        ? data.locations
        : DEFAULT_TRIP_META.locations
  };
}

function normalizeExpense(raw: unknown, idFallback?: string): ExpenseDoc {
  const e = (raw && typeof raw === "object" ? raw : {}) as Partial<ExpenseDoc>;
  const now = new Date().toISOString();
  return {
    ...(e as ExpenseDoc),
    id: e.id || idFallback || makeDocId("exp"),
    docType: "expense",
    splits: e.splits && typeof e.splits === "object" ? e.splits : {},
    timestamp: e.timestamp || e.createdAt || now,
    createdAt: e.createdAt || now,
    updatedAt: e.updatedAt || now
  };
}

function loadLocalCache(): Omit<TripStoreSnapshot, "syncStatus" | "pendingCount" | "quotaReads" | "quotaWrites"> {
  try {
    const raw = localStorage.getItem(LS_CACHE_KEY);
    if (!raw) {
      return { meta: DEFAULT_TRIP_META, expenses: [], settlements: [], kitty: [], collections: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      meta: normalizeMeta(parsed.meta),
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses.map((e: unknown) => normalizeExpense(e)) : [],
      settlements: Array.isArray(parsed.settlements) ? parsed.settlements : [],
      kitty: Array.isArray(parsed.kitty) ? parsed.kitty : [],
      collections: Array.isArray(parsed.collections) ? parsed.collections : []
    };
  } catch {
    return { meta: DEFAULT_TRIP_META, expenses: [], settlements: [], kitty: [], collections: [] };
  }
}

function saveLocalCache(data: {
  meta: TripMetaDoc;
  expenses: ExpenseDoc[];
  settlements: SettlementDoc[];
  kitty: KittyContributionDoc[];
  collections: TripCollectionDoc[];
}) {
  try {
    localStorage.setItem(LS_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function resolveSyncStatus(pendingCount: number, hasPendingWrites = false): SyncStatus {
  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
  if (!db) return "local-only";
  if (!isOnline || lastCloudWriteError) return "offline-saved";
  if (pendingCount > 0 || hasPendingWrites) return "syncing";
  return "online-synced";
}

function emitCurrentLocalState() {
  if (!activeListener) return;
  const cached = loadLocalCache();
  const pendingIds = getPendingIds();
  activeListener({
    ...cached,
    syncStatus: resolveSyncStatus(pendingIds.size, false),
    pendingCount: pendingIds.size,
    quotaReads,
    quotaWrites
  });
}

function initFirebaseOnce(): Firestore | null {
  if (db) return db;
  try {
    app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      }),
      experimentalAutoDetectLongPolling: true
    });
    return db;
  } catch (err) {
    console.warn("[SpitiDB] Firestore init fallback to local mode:", err);
    return null;
  }
}

export async function subscribeTripStore(
  onChange: (snapshot: TripStoreSnapshot) => void
): Promise<Unsubscribe> {
  activeListener = onChange;
  const cached = loadLocalCache();
  const initialPending = getPendingIds().size;

  // Emit cached data immediately for 0ms local-first startup
  onChange({
    ...cached,
    syncStatus: resolveSyncStatus(initialPending, false),
    pendingCount: initialPending,
    quotaReads,
    quotaWrites
  });

  const firestore = initFirebaseOnce();
  if (!firestore) {
    onChange({
      ...cached,
      syncStatus: "local-only",
      pendingCount: initialPending,
      quotaReads,
      quotaWrites
    });
    return () => {
      activeListener = null;
    };
  }

  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
  if (app && isOnline) {
    try {
      const auth = getAuth(app);
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
    } catch {
      // Anonymous auth optional; rules do not require it
    }
  }

  const colRef = collection(firestore, COLLECTION_NAME);

  const unsub = onSnapshot(
    colRef,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.metadata.fromCache) {
        quotaReads += Math.max(1, snap.docChanges().length);
      }

      const prevLocal = loadLocalCache();
      const localPendingIds = getPendingIds();
      const isServerSnap = !snap.metadata.fromCache;

      let meta: TripMetaDoc = localPendingIds.has(META_DOC_ID) ? prevLocal.meta : cached.meta;
      const expenses: ExpenseDoc[] = [];
      const settlements: SettlementDoc[] = [];
      const kitty: KittyContributionDoc[] = [];
      const collections: TripCollectionDoc[] = [];
      const serverDocIds = new Set<string>();
      let pendingCount = 0;

      snap.forEach((docSnap) => {
        serverDocIds.add(docSnap.id);
        const data = docSnap.data();
        const isPending = docSnap.metadata.hasPendingWrites || localPendingIds.has(docSnap.id);

        if (docSnap.id === META_DOC_ID || data.docType === "meta") {
          const serverMeta = normalizeMeta(data);
          const localUpdated = prevLocal.meta.updatedAt || "";
          const serverUpdated = serverMeta.updatedAt || "";

          if (!localPendingIds.has(META_DOC_ID) || (isServerSnap && serverUpdated >= localUpdated)) {
            meta = serverMeta;
            if (isServerSnap && localPendingIds.has(META_DOC_ID)) {
              clearPendingId(META_DOC_ID);
              localPendingIds.delete(META_DOC_ID);
            }
          }
        } else if (data.docType === "expense" || docSnap.id.startsWith("exp_")) {
          if (!localPendingIds.has(docSnap.id) || isServerSnap) {
            if (isServerSnap && localPendingIds.has(docSnap.id)) {
              clearPendingId(docSnap.id);
              localPendingIds.delete(docSnap.id);
            }
            expenses.push({ ...normalizeExpense(data, docSnap.id), pendingSync: docSnap.metadata.hasPendingWrites });
          }
        } else if (data.docType === "settlement" || docSnap.id.startsWith("stl_")) {
          if (!localPendingIds.has(docSnap.id) || isServerSnap) {
            if (isServerSnap && localPendingIds.has(docSnap.id)) {
              clearPendingId(docSnap.id);
              localPendingIds.delete(docSnap.id);
            }
            settlements.push({ ...(data as SettlementDoc), id: docSnap.id, pendingSync: isPending });
          }
        } else if (data.docType === "kitty" || docSnap.id.startsWith("kit_")) {
          if (!localPendingIds.has(docSnap.id) || isServerSnap) {
            if (isServerSnap && localPendingIds.has(docSnap.id)) {
              clearPendingId(docSnap.id);
              localPendingIds.delete(docSnap.id);
            }
            kitty.push({ ...(data as KittyContributionDoc), id: docSnap.id, pendingSync: isPending });
          }
        } else if (data.docType === "collection" || docSnap.id.startsWith("col_")) {
          if (!localPendingIds.has(docSnap.id) || isServerSnap) {
            if (isServerSnap && localPendingIds.has(docSnap.id)) {
              clearPendingId(docSnap.id);
              localPendingIds.delete(docSnap.id);
            }
            collections.push({ ...(data as TripCollectionDoc), id: docSnap.id, pendingSync: isPending });
          }
        }

        if (docSnap.metadata.hasPendingWrites) {
          pendingCount++;
        }
      });

      for (const e of prevLocal.expenses) {
        if (localPendingIds.has(e.id) && !serverDocIds.has(e.id)) expenses.push({ ...e, pendingSync: true });
      }
      for (const s of prevLocal.settlements) {
        if (localPendingIds.has(s.id) && !serverDocIds.has(s.id)) settlements.push({ ...s, pendingSync: true });
      }
      for (const k of prevLocal.kitty) {
        if (localPendingIds.has(k.id) && !serverDocIds.has(k.id)) kitty.push({ ...k, pendingSync: true });
      }
      for (const c of prevLocal.collections) {
        if (localPendingIds.has(c.id) && !serverDocIds.has(c.id)) collections.push({ ...c, pendingSync: true });
      }

      pendingCount += localPendingIds.size;

      // Auto-flush any remaining local-only pending docs when connected to server
      if (isServerSnap && localPendingIds.size > 0 && !flushingPending) {
        flushingPending = true;
        void (async () => {
          try {
            if (localPendingIds.has(META_DOC_ID)) {
              await syncSet(META_DOC_ID, prevLocal.meta as unknown as Record<string, unknown>, true);
            }
            for (const e of prevLocal.expenses) {
              if (localPendingIds.has(e.id)) await syncSet(e.id, e as unknown as Record<string, unknown>);
            }
            for (const s of prevLocal.settlements) {
              if (localPendingIds.has(s.id)) await syncSet(s.id, s as unknown as Record<string, unknown>);
            }
            for (const k of prevLocal.kitty) {
              if (localPendingIds.has(k.id)) await syncSet(k.id, k as unknown as Record<string, unknown>);
            }
            for (const c of prevLocal.collections) {
              if (localPendingIds.has(c.id)) await syncSet(c.id, c as unknown as Record<string, unknown>);
            }
          } finally {
            flushingPending = false;
          }
        })();
      }

      expenses.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      settlements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      kitty.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      collections.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const nextData = { meta, expenses, settlements, kitty, collections };
      saveLocalCache(nextData);

      onChange({
        ...nextData,
        syncStatus: resolveSyncStatus(pendingCount, snap.metadata.hasPendingWrites),
        pendingCount,
        quotaReads,
        quotaWrites
      });
    },
    (err) => {
      console.warn("[SpitiDB] Snapshot listener notice:", err);
      lastCloudWriteError = true;
      emitCurrentLocalState();
    }
  );

  return () => {
    activeListener = null;
    unsub();
  };
}

async function syncSet(docId: string, payload: Record<string, unknown>, merge = false): Promise<void> {
  if (!db) return;
  quotaWrites += 1;
  try {
    await setDoc(doc(db, COLLECTION_NAME, docId), payload, merge ? { merge: true } : {});
    clearPendingId(docId);
  } catch (err) {
    lastCloudWriteError = true;
    console.warn(`[SpitiDB] Cloud sync deferred for ${docId} (saved locally):`, err);
  } finally {
    emitCurrentLocalState();
  }
}

async function syncDelete(docId: string): Promise<void> {
  if (!db) return;
  quotaWrites += 1;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, docId));
    clearPendingId(docId);
  } catch (err) {
    lastCloudWriteError = true;
    console.warn(`[SpitiDB] Cloud delete deferred for ${docId} (removed locally):`, err);
  } finally {
    emitCurrentLocalState();
  }
}

export async function saveTripMeta(meta: TripMetaDoc): Promise<void> {
  const payload: TripMetaDoc = {
    ...meta,
    id: "trip_meta",
    docType: "meta",
    updatedAt: new Date().toISOString()
  };

  markPendingId(META_DOC_ID);
  const cached = loadLocalCache();
  saveLocalCache({ ...cached, meta: payload });
  emitCurrentLocalState();

  await syncSet(META_DOC_ID, payload as unknown as Record<string, unknown>, true);
}

export async function upsertExpense(expense: ExpenseDoc): Promise<void> {
  const payload: ExpenseDoc = {
    ...expense,
    docType: "expense",
    updatedAt: new Date().toISOString()
  };
  delete payload.pendingSync;

  markPendingId(payload.id);
  const cached = loadLocalCache();
  const idx = cached.expenses.findIndex((e) => e.id === payload.id);
  const nextExpenses =
    idx >= 0
      ? cached.expenses.map((e) => (e.id === payload.id ? payload : e))
      : [payload, ...cached.expenses];
  saveLocalCache({ ...cached, expenses: nextExpenses });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeExpense(expenseId: string): Promise<void> {
  clearPendingId(expenseId);
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    expenses: cached.expenses.filter((e) => e.id !== expenseId)
  });
  emitCurrentLocalState();

  await syncDelete(expenseId);
}

export async function addSettlement(settlement: SettlementDoc): Promise<void> {
  const payload: SettlementDoc = { ...settlement, docType: "settlement" };
  delete payload.pendingSync;

  markPendingId(payload.id);
  const cached = loadLocalCache();
  saveLocalCache({ ...cached, settlements: [payload, ...cached.settlements] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeSettlement(settlementId: string): Promise<void> {
  clearPendingId(settlementId);
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    settlements: cached.settlements.filter((s) => s.id !== settlementId)
  });
  emitCurrentLocalState();

  await syncDelete(settlementId);
}

export async function addKittyContribution(entry: KittyContributionDoc): Promise<void> {
  const payload: KittyContributionDoc = { ...entry, docType: "kitty" };
  delete payload.pendingSync;

  markPendingId(payload.id);
  const cached = loadLocalCache();
  saveLocalCache({ ...cached, kitty: [payload, ...cached.kitty] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeKittyContribution(id: string): Promise<void> {
  clearPendingId(id);
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    kitty: cached.kitty.filter((k) => k.id !== id)
  });
  emitCurrentLocalState();

  await syncDelete(id);
}

export async function addCollectionPayment(entry: TripCollectionDoc): Promise<void> {
  const payload: TripCollectionDoc = { ...entry, docType: "collection" };
  delete payload.pendingSync;

  markPendingId(payload.id);
  const cached = loadLocalCache();
  saveLocalCache({ ...cached, collections: [payload, ...cached.collections] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeCollectionPayment(id: string): Promise<void> {
  clearPendingId(id);
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    collections: cached.collections.filter((c) => c.id !== id)
  });
  emitCurrentLocalState();

  await syncDelete(id);
}
