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
  { id: "m5", name: "Ashutosh", initials: "AS", color: "#10b981", role: "member", upiId: "", pinHash: DEMO_PIN_HASH, mustChangePin: true, sharingTier: "2-sharing", goingTicketPaise: 0, returnTicketPaise: 0 }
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
    color: "#22d3ee",
    bgClass: "bg-cyan-500/15 border-cyan-500/30",
    textClass: "text-cyan-300",
    shortLabel: "Travel"
  },
  {
    id: "Stays & Homestays",
    color: "#818cf8",
    bgClass: "bg-indigo-500/15 border-indigo-500/30",
    textClass: "text-indigo-300",
    shortLabel: "Stays"
  },
  {
    id: "Food & Cafes",
    color: "#f59e0b",
    bgClass: "bg-amber-500/15 border-amber-500/30",
    textClass: "text-amber-300",
    shortLabel: "Food"
  },
  {
    id: "Permits & Entry",
    color: "#10b981",
    bgClass: "bg-emerald-500/15 border-emerald-500/30",
    textClass: "text-emerald-300",
    shortLabel: "Permits"
  },
  {
    id: "Winter Gear & Rentals",
    color: "#38bdf8",
    bgClass: "bg-sky-500/15 border-sky-500/30",
    textClass: "text-sky-300",
    shortLabel: "Gear"
  },
  {
    id: "Heaters & Essentials",
    color: "#fb7185",
    bgClass: "bg-rose-500/15 border-rose-500/30",
    textClass: "text-rose-300",
    shortLabel: "Heaters"
  },
  {
    id: "Shopping & Souvenirs",
    color: "#c084fc",
    bgClass: "bg-purple-500/15 border-purple-500/30",
    textClass: "text-purple-300",
    shortLabel: "Shopping"
  },
  {
    id: "Misc",
    color: "#94a3b8",
    bgClass: "bg-slate-500/15 border-slate-500/30",
    textClass: "text-slate-300",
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
