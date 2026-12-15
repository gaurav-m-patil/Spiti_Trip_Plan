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
import { COLLECTION_NAME, DEFAULT_TRIP_META, META_DOC_ID } from "./constants";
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
  if (!set.has(id)) return;
  set.delete(id);
  try {
    localStorage.setItem(LS_PENDING_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore
  }
}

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

export function makeDocId(prefix: "exp" | "stl" | "kit" | "col"): string {
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `${prefix}_${Date.now()}_${rand}`;
}

function loadLocalCache(): Omit<TripStoreSnapshot, "syncStatus" | "pendingCount" | "quotaReads" | "quotaWrites"> {
  try {
    const raw = localStorage.getItem(LS_CACHE_KEY);
    if (!raw) {
      return { meta: DEFAULT_TRIP_META, expenses: [], settlements: [], kitty: [], collections: [] };
    }
    const parsed = JSON.parse(raw);
    return {
      meta: parsed.meta ?? DEFAULT_TRIP_META,
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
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

function initFirebaseOnce(): Firestore | null {
  if (db) return db;
  try {
    app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
      })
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
  const cached = loadLocalCache();
  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

  // Emit cached data immediately for 0ms startup
  onChange({
    ...cached,
    syncStatus: isOnline ? "syncing" : "offline-saved",
    pendingCount: 0,
    quotaReads,
    quotaWrites
  });

  const firestore = initFirebaseOnce();
  if (!firestore) {
    onChange({
      ...cached,
      syncStatus: "local-only",
      pendingCount: 0,
      quotaReads,
      quotaWrites
    });
    return () => {};
  }

  // Silent anonymous auth for Spark rules (`request.auth != null`) without login friction
  if (app && isOnline) {
    try {
      const auth = getAuth(app);
      if (!auth.currentUser) {
        await signInAnonymously(auth);
      }
    } catch (err) {
      console.warn("[SpitiDB] Anonymous auth notice (continuing with local cache):", err);
    }
  }

  const colRef = collection(firestore, COLLECTION_NAME);

  // Single unified collection listener with metadata changes for offline/pending badges
  const unsub = onSnapshot(
    colRef,
    { includeMetadataChanges: true },
    (snap) => {
      if (!snap.metadata.fromCache) {
        quotaReads += Math.max(1, snap.docChanges().length);
      }

      const prevLocal = loadLocalCache();
      const localPendingIds = getPendingIds();

      let meta: TripMetaDoc = localPendingIds.has(META_DOC_ID) ? prevLocal.meta : cached.meta;
      const expenses: ExpenseDoc[] = [];
      const settlements: SettlementDoc[] = [];
      const kitty: KittyContributionDoc[] = [];
      const collections: TripCollectionDoc[] = [];
      let pendingCount = localPendingIds.size;

      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const isPending = docSnap.metadata.hasPendingWrites || localPendingIds.has(docSnap.id);
        if (docSnap.metadata.hasPendingWrites) pendingCount++;

        if (docSnap.id === META_DOC_ID || data.docType === "meta") {
          if (!localPendingIds.has(META_DOC_ID)) {
            meta = { ...(data as TripMetaDoc), id: "trip_meta" };
          }
        } else if (data.docType === "expense" || docSnap.id.startsWith("exp_")) {
          if (!localPendingIds.has(docSnap.id)) {
            expenses.push({ ...(data as ExpenseDoc), id: docSnap.id, pendingSync: isPending });
          }
        } else if (data.docType === "settlement" || docSnap.id.startsWith("stl_")) {
          if (!localPendingIds.has(docSnap.id)) {
            settlements.push({ ...(data as SettlementDoc), id: docSnap.id, pendingSync: isPending });
          }
        } else if (data.docType === "kitty" || docSnap.id.startsWith("kit_")) {
          if (!localPendingIds.has(docSnap.id)) {
            kitty.push({ ...(data as KittyContributionDoc), id: docSnap.id, pendingSync: isPending });
          }
        } else if (data.docType === "collection" || docSnap.id.startsWith("col_")) {
          if (!localPendingIds.has(docSnap.id)) {
            collections.push({ ...(data as TripCollectionDoc), id: docSnap.id, pendingSync: isPending });
          }
        }
      });

      // Preserve any local-first pending items that haven't synced to cloud yet
      for (const e of prevLocal.expenses) {
        if (localPendingIds.has(e.id)) expenses.push({ ...e, pendingSync: true });
      }
      for (const s of prevLocal.settlements) {
        if (localPendingIds.has(s.id)) settlements.push({ ...s, pendingSync: true });
      }
      for (const k of prevLocal.kitty) {
        if (localPendingIds.has(k.id)) kitty.push({ ...k, pendingSync: true });
      }
      for (const c of prevLocal.collections) {
        if (localPendingIds.has(c.id)) collections.push({ ...c, pendingSync: true });
      }

      expenses.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      settlements.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      kitty.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      collections.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const nextData = { meta, expenses, settlements, kitty, collections };
      saveLocalCache(nextData);

      const currentlyOnline = typeof navigator !== "undefined" ? navigator.onLine : true;
      let syncStatus: SyncStatus = "online-synced";
      if (!currentlyOnline || snap.metadata.fromCache) {
        syncStatus = pendingCount > 0 || !currentlyOnline ? "offline-saved" : "online-synced";
      }
      if (currentlyOnline && (pendingCount > 0 || snap.metadata.hasPendingWrites)) {
        syncStatus = "syncing";
      }

      onChange({
        ...nextData,
        syncStatus,
        pendingCount,
        quotaReads,
        quotaWrites
      });
    },
    (err) => {
      console.warn("[SpitiDB] Snapshot listener notice:", err);
      onChange({
        ...loadLocalCache(),
        syncStatus: typeof navigator !== "undefined" && !navigator.onLine ? "offline-saved" : "local-only",
        pendingCount: 0,
        quotaReads,
        quotaWrites
      });
    }
  );

  return unsub;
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

  if (db) {
    quotaWrites += 1;
    try {
      await setDoc(doc(db, COLLECTION_NAME, META_DOC_ID), payload, { merge: true });
      clearPendingId(META_DOC_ID);
    } catch (err) {
      console.warn("[SpitiDB] Cloud meta sync deferred (saved locally):", err);
    }
  }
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

  if (db) {
    quotaWrites += 1;
    try {
      await setDoc(doc(db, COLLECTION_NAME, payload.id), payload);
      clearPendingId(payload.id);
    } catch (err) {
      console.warn("[SpitiDB] Cloud expense sync deferred (saved locally):", err);
    }
  }
}

export async function removeExpense(expenseId: string): Promise<void> {
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    expenses: cached.expenses.filter((e) => e.id !== expenseId)
  });

  if (db) {
    quotaWrites += 1;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, expenseId));
    } catch (err) {
      console.warn("[SpitiDB] Cloud expense delete deferred (removed locally):", err);
    }
  }
}

export async function addSettlement(settlement: SettlementDoc): Promise<void> {
  const payload: SettlementDoc = { ...settlement, docType: "settlement" };
  delete payload.pendingSync;

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, settlements: [payload, ...cached.settlements] });

  if (db) {
    quotaWrites += 1;
    try {
      await setDoc(doc(db, COLLECTION_NAME, payload.id), payload);
    } catch (err) {
      console.warn("[SpitiDB] Cloud settlement sync deferred (saved locally):", err);
    }
  }
}

export async function removeSettlement(settlementId: string): Promise<void> {
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    settlements: cached.settlements.filter((s) => s.id !== settlementId)
  });

  if (db) {
    quotaWrites += 1;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, settlementId));
    } catch (err) {
      console.warn("[SpitiDB] Cloud settlement delete deferred (removed locally):", err);
    }
  }
}

export async function addKittyContribution(entry: KittyContributionDoc): Promise<void> {
  const payload: KittyContributionDoc = { ...entry, docType: "kitty" };
  delete payload.pendingSync;

  const cached = loadLocalCache();
  saveLocalCache({ ...cached, kitty: [payload, ...cached.kitty] });

  if (db) {
    quotaWrites += 1;
    try {
      await setDoc(doc(db, COLLECTION_NAME, payload.id), payload);
    } catch (err) {
      console.warn("[SpitiDB] Cloud kitty sync deferred (saved locally):", err);
    }
  }
}

export async function removeKittyContribution(id: string): Promise<void> {
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    kitty: cached.kitty.filter((k) => k.id !== id)
  });

  if (db) {
    quotaWrites += 1;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
    } catch (err) {
      console.warn("[SpitiDB] Cloud kitty delete deferred (removed locally):", err);
    }
  }
}

export async function addCollectionPayment(entry: TripCollectionDoc): Promise<void> {
  const payload: TripCollectionDoc = { ...entry, docType: "collection" };
  delete payload.pendingSync;

  markPendingId(payload.id);
  const cached = loadLocalCache();
  saveLocalCache({ ...cached, collections: [payload, ...cached.collections] });

  if (db) {
    quotaWrites += 1;
    try {
      await setDoc(doc(db, COLLECTION_NAME, payload.id), payload);
      clearPendingId(payload.id);
    } catch (err) {
      console.warn("[SpitiDB] Cloud collection sync deferred (saved locally):", err);
    }
  }
}

export async function removeCollectionPayment(id: string): Promise<void> {
  const cached = loadLocalCache();
  saveLocalCache({
    ...cached,
    collections: cached.collections.filter((c) => c.id !== id)
  });

  if (db) {
    quotaWrites += 1;
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, id));
    } catch (err) {
      console.warn("[SpitiDB] Cloud collection delete deferred (removed locally):", err);
    }
  }
}
