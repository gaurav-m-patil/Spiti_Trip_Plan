import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocFromServer,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe
} from "firebase/firestore";
import { COLLECTION_NAME, DEFAULT_PACKAGE_TIERS, DEFAULT_TRIP_META, META_DOC_ID } from "./constants";
import { DEMO_PIN_HASH } from "./pin";
import type {
  ExpenseDoc,
  KittyContributionDoc,
  Member,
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
const LEGACY_PENDING_KEY = `spiti_${COLLECTION_NAME}_pending_v1`;

export interface TripStoreSnapshot {
  meta: TripMetaDoc;
  expenses: ExpenseDoc[];
  settlements: SettlementDoc[];
  kitty: KittyContributionDoc[];
  collections: TripCollectionDoc[];
  syncStatus: SyncStatus;
  cloudLoaded: boolean;
  pendingCount: number;
  quotaReads: number;
  quotaWrites: number;
}

let app: FirebaseApp | null = null;
let db: Firestore | null = null;
let quotaReads = 0;
let quotaWrites = 0;
let lastCloudWriteError = false;
let activeListener: ((snap: TripStoreSnapshot) => void) | null = null;
let metaWriteQueue: Promise<unknown> = Promise.resolve();

export function makeDocId(prefix: "exp" | "stl" | "kit" | "col"): string {
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `${prefix}_${Date.now()}_${rand}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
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

function loadLocalCache(): Omit<TripStoreSnapshot, "syncStatus" | "cloudLoaded" | "pendingCount" | "quotaReads" | "quotaWrites"> {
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

function emitCurrentLocalState(cloudLoaded = true) {
  if (!activeListener) return;
  const cached = loadLocalCache();
  activeListener({
    ...cached,
    syncStatus: resolveSyncStatus(0, false),
    cloudLoaded,
    pendingCount: 0,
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
  // Clean up legacy pending queue so deleted items are never resurrected across devices
  try {
    localStorage.removeItem(LEGACY_PENDING_KEY);
  } catch {
    // Ignore
  }

  activeListener = onChange;
  const cached = loadLocalCache();
  const hasLocalCache = Boolean(localStorage.getItem(LS_CACHE_KEY));

  onChange({
    ...cached,
    syncStatus: resolveSyncStatus(0, false),
    cloudLoaded: hasLocalCache,
    pendingCount: 0,
    quotaReads,
    quotaWrites
  });

  const firestore = initFirebaseOnce();
  if (!firestore) {
    onChange({
      ...cached,
      syncStatus: "local-only",
      cloudLoaded: true,
      pendingCount: 0,
      quotaReads,
      quotaWrites
    });
    return () => {
      activeListener = null;
    };
  }

  const colRef = collection(firestore, COLLECTION_NAME);

  const unsub = onSnapshot(
    colRef,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.metadata.fromCache) {
        quotaReads += Math.max(1, snap.docChanges().length);
      }

      let meta: TripMetaDoc = cached.meta;
      const expenses: ExpenseDoc[] = [];
      const settlements: SettlementDoc[] = [];
      const kitty: KittyContributionDoc[] = [];
      const collections: TripCollectionDoc[] = [];
      let pendingCount = 0;

      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const isPending = docSnap.metadata.hasPendingWrites;
        if (isPending) pendingCount++;

        if (docSnap.id === META_DOC_ID || data.docType === "meta") {
          meta = normalizeMeta(data);
        } else if (data.docType === "expense" || docSnap.id.startsWith("exp_")) {
          expenses.push({ ...normalizeExpense(data, docSnap.id), pendingSync: isPending });
        } else if (data.docType === "settlement" || docSnap.id.startsWith("stl_")) {
          settlements.push({ ...(data as SettlementDoc), id: docSnap.id, pendingSync: isPending });
        } else if (data.docType === "kitty" || docSnap.id.startsWith("kit_")) {
          kitty.push({ ...(data as KittyContributionDoc), id: docSnap.id, pendingSync: isPending });
        } else if (data.docType === "collection" || docSnap.id.startsWith("col_")) {
          collections.push({ ...(data as TripCollectionDoc), id: docSnap.id, pendingSync: isPending });
        }
      });

      expenses.sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp));
      settlements.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      kitty.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
      collections.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

      const nextData = { meta, expenses, settlements, kitty, collections };
      saveLocalCache(nextData);

      if (!snap.metadata.fromCache) {
        lastCloudWriteError = false;
      }

      onChange({
        ...nextData,
        syncStatus: resolveSyncStatus(pendingCount, snap.metadata.hasPendingWrites),
        cloudLoaded: !snap.metadata.fromCache || hasLocalCache || snap.size > 0,
        pendingCount,
        quotaReads,
        quotaWrites
      });
    },
    (err) => {
      console.warn("[SpitiDB] Snapshot listener notice:", err);
      lastCloudWriteError = true;
      emitCurrentLocalState(true);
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
    await setDoc(doc(db, COLLECTION_NAME, docId), stripUndefined(payload), merge ? { merge: true } : {});
    lastCloudWriteError = false;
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
    lastCloudWriteError = false;
  } catch (err) {
    lastCloudWriteError = true;
    console.warn(`[SpitiDB] Cloud delete deferred for ${docId} (removed locally):`, err);
  } finally {
    emitCurrentLocalState();
  }
}

export async function saveTripMeta(
  meta: TripMetaDoc,
  options?: { replaceAllPins?: boolean }
): Promise<void> {
  const payload: TripMetaDoc = {
    ...meta,
    id: "trip_meta",
    docType: "meta",
    updatedAt: new Date().toISOString()
  };

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, meta: payload });
  emitCurrentLocalState();

  if (!db) return;

  metaWriteQueue = metaWriteQueue
    .catch(() => {})
    .then(async () => {
      if (!db) return;
      let finalPayload = payload;
      if (!options?.replaceAllPins) {
        try {
          const serverSnap = await getDocFromServer(doc(db, COLLECTION_NAME, META_DOC_ID));
          if (serverSnap.exists()) {
            const serverMeta = normalizeMeta(serverSnap.data());
            const serverMap = new Map(serverMeta.members.map((m) => [m.id, m]));
            finalPayload = {
              ...payload,
              members: payload.members.map((m) => {
                const srv = serverMap.get(m.id);
                if (!srv) return m;
                if (srv.mustChangePin === false && m.mustChangePin !== false) {
                  return { ...m, pinHash: srv.pinHash, mustChangePin: false };
                }
                return m;
              })
            };
            saveLocalCache({ ...loadLocalCache(), meta: finalPayload });
          }
        } catch {
          // Offline: proceed with local payload
        }
      }
      await syncSet(META_DOC_ID, finalPayload as unknown as Record<string, unknown>, true);
    });

  await metaWriteQueue;
}

export async function updateMemberInMeta(
  memberId: string,
  patch: Partial<Member>
): Promise<TripMetaDoc> {
  const cached = loadLocalCache();
  const localNext: TripMetaDoc = {
    ...cached.meta,
    members: cached.meta.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
    updatedAt: new Date().toISOString()
  };
  saveLocalCache({ ...cached, meta: localNext });
  emitCurrentLocalState();

  if (!db) return localNext;

  const task = metaWriteQueue
    .catch(() => {})
    .then(async () => {
      const latestLocal = loadLocalCache().meta;
      let base = latestLocal;
      if (db && (typeof navigator === "undefined" || navigator.onLine)) {
        try {
          const serverSnap = await getDocFromServer(doc(db, COLLECTION_NAME, META_DOC_ID));
          if (serverSnap.exists()) {
            const srv = normalizeMeta(serverSnap.data());
            // Use server only if it is newer than our queued local state
            if ((srv.updatedAt || "") > (latestLocal.updatedAt || "")) {
              base = srv;
            }
          }
        } catch {
          // Offline
        }
      }
      const next: TripMetaDoc = {
        ...base,
        members: base.members.map((m) => (m.id === memberId ? { ...m, ...patch } : m)),
        updatedAt: new Date().toISOString()
      };
      saveLocalCache({ ...loadLocalCache(), meta: next });
      await syncSet(META_DOC_ID, next as unknown as Record<string, unknown>, true);
      return next;
    });

  metaWriteQueue = task;
  return task;
}

export async function resetMemberPin(memberId: string): Promise<TripMetaDoc> {
  return updateMemberInMeta(memberId, {
    pinHash: DEMO_PIN_HASH,
    adminPinEnc: "",
    mustChangePin: true
  });
}

export async function updateSharedGearInMeta(
  gearId: string,
  memberId: string | null
): Promise<TripMetaDoc> {
  const applyPatch = (meta: TripMetaDoc): TripMetaDoc => {
    const nextGear = { ...(meta.sharedGear ?? {}) };
    if (memberId) {
      nextGear[gearId] = memberId;
    } else {
      delete nextGear[gearId];
    }
    return {
      ...meta,
      sharedGear: nextGear,
      updatedAt: new Date().toISOString()
    };
  };

  const cached = loadLocalCache();
  const localNext = applyPatch(cached.meta);
  saveLocalCache({ ...cached, meta: localNext });
  emitCurrentLocalState();

  if (!db) return localNext;

  const task = metaWriteQueue
    .catch(() => {})
    .then(async () => {
      if (!db) return loadLocalCache().meta;
      quotaWrites += 1;
      const now = new Date().toISOString();
      try {
        await updateDoc(doc(db, COLLECTION_NAME, META_DOC_ID), {
          [`sharedGear.${gearId}`]: memberId ? memberId : deleteField(),
          updatedAt: now
        });
        lastCloudWriteError = false;
      } catch (err) {
        lastCloudWriteError = true;
        console.warn(`[SpitiDB] Gear sync deferred for ${gearId}:`, err);
      } finally {
        emitCurrentLocalState();
      }
      return loadLocalCache().meta;
    });

  metaWriteQueue = task;
  return task;
}

export async function upsertExpense(expense: ExpenseDoc): Promise<void> {
  const payload: ExpenseDoc = {
    ...expense,
    docType: "expense",
    updatedAt: new Date().toISOString()
  };
  delete payload.pendingSync;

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

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, settlements: [payload, ...cached.settlements] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeSettlement(settlementId: string): Promise<void> {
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

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, kitty: [payload, ...cached.kitty] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function removeKittyContribution(id: string): Promise<void> {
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

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, collections: [payload, ...cached.collections] });
  emitCurrentLocalState();

  await syncSet(payload.id, payload as unknown as Record<string, unknown>);
}

export async function recordUnifiedSettlementBatch(params: {
  collectionEntry?: TripCollectionDoc;
  settlementEntry?: SettlementDoc;
}): Promise<void> {
  const { collectionEntry, settlementEntry } = params;
  if (!collectionEntry && !settlementEntry) return;

  const cached = loadLocalCache();
  const nextCollections = collectionEntry
    ? [{ ...collectionEntry, docType: "collection" as const }, ...cached.collections]
    : cached.collections;
  const nextSettlements = settlementEntry
    ? [{ ...settlementEntry, docType: "settlement" as const }, ...cached.settlements]
    : cached.settlements;

  saveLocalCache({
    ...cached,
    collections: nextCollections,
    settlements: nextSettlements
  });
  emitCurrentLocalState();

  if (!db) return;
  quotaWrites += (collectionEntry ? 1 : 0) + (settlementEntry ? 1 : 0);
  try {
    const batch = writeBatch(db);
    if (collectionEntry) {
      const cleanCol = { ...collectionEntry, docType: "collection" as const };
      delete cleanCol.pendingSync;
      batch.set(doc(db, COLLECTION_NAME, cleanCol.id), stripUndefined(cleanCol as unknown as Record<string, unknown>));
    }
    if (settlementEntry) {
      const cleanStl = { ...settlementEntry, docType: "settlement" as const };
      delete cleanStl.pendingSync;
      batch.set(doc(db, COLLECTION_NAME, cleanStl.id), stripUndefined(cleanStl as unknown as Record<string, unknown>));
    }
    await batch.commit();
    lastCloudWriteError = false;
  } catch (err) {
    lastCloudWriteError = true;
    console.warn("[SpitiDB] Unified settlement batch deferred (saved locally):", err);
  } finally {
    emitCurrentLocalState();
  }
}

export async function removeCollectionPayment(id: string): Promise<void> {
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    collections: cached.collections.filter((c) => c.id !== id)
  });
  emitCurrentLocalState();

  await syncDelete(id);
}
