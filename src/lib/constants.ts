import type { ExpenseCategory, Member, PackageTiersConfig, SpitiLocation, TripMetaDoc } from "../types/trip";
import { DEMO_PIN_HASH } from "./pin";

export const COLLECTION_NAME = "GP_SPT_expenses";
export const META_DOC_ID = "trip_meta";

export const MEMBER_COLOR_PALETTE = [
  "#22d3ee",
  "#10b981",
  "#f59e0b",
  "#a78bfa",
  "#fb7185",
  "#38bdf8",
  "#34d399",
  "#f472b6"
];

export const DEFAULT_PACKAGE_TIERS: PackageTiersConfig = {
  twoSharingPaise: 0,
  threeSharingPaise: 0,
  gstPercent: 5,
  groupGoingTicketPaise: 0,
  groupReturnTicketPaise: 0
};

export const DEFAULT_MEMBERS: Member[] = [
  { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", role: "organizer", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "2-sharing", goingTicketPaise: 0, returnTicketPaise: 0 },
  { id: "m2", name: "Anjali", initials: "AV", color: "#fb7185", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "3-sharing", goingTicketPaise: 0, returnTicketPaise: 0 },
  { id: "m3", name: "Minal", initials: "MV", color: "#f59e0b", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "3-sharing", goingTicketPaise: 0, returnTicketPaise: 0 },
  { id: "m4", name: "Namrata", initials: "NV", color: "#a78bfa", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "3-sharing", goingTicketPaise: 0, returnTicketPaise: 0 },
  { id: "m5", name: "Ashutosh", initials: "AS", color: "#10b981", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "2-sharing", goingTicketPaise: 0, returnTicketPaise: 0 },
  { id: "m6", name: "Abhishek", initials: "AB", color: "#38bdf8", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "3-sharing", goingTicketPaise: 0, returnTicketPaise: 0 }
];

export const SPITI_LOCATIONS: SpitiLocation[] = [
  "Delhi",
  "Shimla",
  "Rampur",
  "Nako",
  "Tabo",
  "Kaza",
  "Kalpa",
  "Other"
];

export const QUICK_FILL_CHIPS: Array<{
  label: string;
  category: ExpenseCategory;
  defaultAmount?: number;
}> = [
  { label: "Chai & Snacks", category: "Food & Cafes", defaultAmount: 400 },
  { label: "Dinner", category: "Food & Cafes" },
  { label: "Homestay", category: "Stays & Homestays" },
  { label: "4x4 Upgrade", category: "Travel & 4x4" },
  { label: "Heater", category: "Heaters & Essentials" },
  { label: "Fuel / Diesel", category: "Travel & 4x4" },
  { label: "Permits", category: "Permits & Entry" },
  { label: "Maggi & Momos", category: "Food & Cafes", defaultAmount: 320 }
];

export interface CategoryMeta {
  id: ExpenseCategory;
  color: string;
  bgClass: string;
  textClass: string;
  shortLabel: string;
}

export const CATEGORIES: CategoryMeta[] = [
  {
    id: "Travel & 4x4",
    color: "#0891b2",
    bgClass: "bg-cyan-50 border-cyan-200 dark:bg-cyan-500/15 dark:border-cyan-500/30",
    textClass: "text-cyan-700 dark:text-cyan-300",
    shortLabel: "Travel"
  },
  {
    id: "Stays & Homestays",
    color: "#4f46e5",
    bgClass: "bg-indigo-50 border-indigo-200 dark:bg-indigo-500/15 dark:border-indigo-500/30",
    textClass: "text-indigo-700 dark:text-indigo-300",
    shortLabel: "Stays"
  },
  {
    id: "Food & Cafes",
    color: "#d97706",
    bgClass: "bg-amber-50 border-amber-200 dark:bg-amber-500/15 dark:border-amber-500/30",
    textClass: "text-amber-700 dark:text-amber-300",
    shortLabel: "Food"
  },
  {
    id: "Permits & Entry",
    color: "#059669",
    bgClass: "bg-emerald-50 border-emerald-200 dark:bg-emerald-500/15 dark:border-emerald-500/30",
    textClass: "text-emerald-700 dark:text-emerald-300",
    shortLabel: "Permits"
  },
  {
    id: "Winter Gear & Rentals",
    color: "#0284c7",
    bgClass: "bg-sky-50 border-sky-200 dark:bg-sky-500/15 dark:border-sky-500/30",
    textClass: "text-sky-700 dark:text-sky-300",
    shortLabel: "Gear"
  },
  {
    id: "Heaters & Essentials",
    color: "#e11d48",
    bgClass: "bg-rose-50 border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30",
    textClass: "text-rose-700 dark:text-rose-300",
    shortLabel: "Heaters"
  },
  {
    id: "Shopping & Souvenirs",
    color: "#9333ea",
    bgClass: "bg-purple-50 border-purple-200 dark:bg-purple-500/15 dark:border-purple-500/30",
    textClass: "text-purple-700 dark:text-purple-300",
    shortLabel: "Shopping"
  },
  {
    id: "Misc",
    color: "#475569",
    bgClass: "bg-slate-100 border-slate-300 dark:bg-slate-500/15 dark:border-slate-500/30",
    textClass: "text-slate-700 dark:text-slate-300",
    shortLabel: "Misc"
  }
];

export const CATEGORY_MAP = new Map<ExpenseCategory, CategoryMeta>(
  CATEGORIES.map((c) => [c.id, c])
);

export const DEFAULT_TRIP_META: TripMetaDoc = {
  id: "trip_meta",
  docType: "meta",
  tripName: "Winter Spiti Valley",
  members: DEFAULT_MEMBERS,
  budgetPaise: 0,
  packageTiers: DEFAULT_PACKAGE_TIERS,
  locations: SPITI_LOCATIONS,
  currency: "INR",
  updatedAt: new Date().toISOString()
};
