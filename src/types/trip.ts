export type SplitMode = "equal" | "exact" | "shares" | "personal";
export type PaymentMode = "Cash" | "UPI" | "Card";
export type SharingTier = "2-sharing" | "3-sharing" | "custom";

export type ExpenseCategory =
  | "Travel & 4x4"
  | "Stays & Homestays"
  | "Food & Cafes"
  | "Permits & Entry"
  | "Winter Gear & Rentals"
  | "Heaters & Essentials"
  | "Shopping & Souvenirs"
  | "Misc";

export type SpitiLocation =
  | "Delhi"
  | "Shimla"
  | "Rampur"
  | "Nako"
  | "Tabo"
  | "Kaza"
  | "Kalpa"
  | "Other";

export interface Member {
  id: string;
  name: string;
  initials: string;
  color: string;
  role?: "organizer" | "member";
  upiId?: string;
  pinHash?: string;
  adminPinEnc?: string;
  mustChangePin?: boolean;
  sharingTier?: SharingTier;
  customPackagePaise?: number;
  goingTicketPaise?: number;
  returnTicketPaise?: number;
  ticketPaise?: number; // legacy fallback
}

export interface PackageTiersConfig {
  twoSharingPaise: number;
  threeSharingPaise: number;
  gstPercent: number; // e.g. 5 for 5% GST (applied to package only, not tickets)
  groupGoingTicketPaise?: number; // Common going ticket total split equally across all members
  groupReturnTicketPaise?: number; // Common return ticket total (0 until booked) split equally
}

export interface TripMetaDoc {
  id: "trip_meta";
  docType: "meta";
  tripName: string;
  members: Member[];
  budgetPaise: number;
  packageTiers?: PackageTiersConfig;
  sharedGear?: Record<string, string>; // gearId -> memberId
  locations: SpitiLocation[];
  currency: "INR";
  updatedAt: string;
}

export interface ExpenseDoc {
  id: string; // exp_<epochMs>_<rand4>
  docType: "expense";
  title: string;
  amountPaise: number;
  paidBy: string; // memberId or "kitty"
  loggedBy: string;
  splitMode: SplitMode;
  splits: Record<string, number>; // memberId -> paise
  shares?: Record<string, number>; // memberId -> ratio
  category: ExpenseCategory;
  paymentMode: PaymentMode;
  location: SpitiLocation;
  note?: string;
  date: string; // YYYY-MM-DD
  timestamp: string; // ISO-8601
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface SettlementDoc {
  id: string; // stl_<epochMs>_<rand4>
  docType: "settlement";
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
  paymentMode: PaymentMode;
  loggedBy?: string;
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface KittyContributionDoc {
  id: string; // kit_<epochMs>_<rand4>
  docType: "kitty";
  memberId: string;
  amountPaise: number;
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface TripCollectionDoc {
  id: string; // col_<epochMs>_<rand4>
  docType: "collection";
  memberId: string;
  amountPaise: number;
  paymentMode: PaymentMode;
  note?: string;
  date: string; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
}

export interface MemberCollectionStatus {
  member: Member;
  sharingTier: SharingTier;
  packageBasePaise: number;
  gstPaise: number;
  packageWithGstPaise: number;
  goingTicketPaise: number;
  returnTicketPaise: number;
  ticketsTotalPaise: number;
  totalDuePaise: number;
  paidPaise: number;
  remainingPaise: number;
}

export interface MemberBalance {
  member: Member;
  totalPaidPaise: number;
  fairSharePaise: number;
  personalSpendPaise: number;
  settledPaidPaise: number;
  settledReceivedPaise: number;
  kittyContributedPaise: number;
  netPaise: number; // +ve = gets back, -ve = owes
}

export interface SimplifiedTransfer {
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
}

export type SyncStatus = "online-synced" | "offline-saved" | "syncing" | "local-only";
export type ActiveTab = "add" | "pool" | "balances" | "activity" | "tripkit";
