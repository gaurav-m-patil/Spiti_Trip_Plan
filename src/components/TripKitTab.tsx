import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Backpack,
  Camera,
  Check,
  Compass,
  Copy,
  ExternalLink,
  HeartPulse,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  ShieldAlert,
  Shirt,
  Snowflake,
  Stethoscope,
  Train,
  Trash2,
  Users,
  Utensils,
  Wallet
} from "lucide-react";
import { getLocalDateStr } from "../lib/access";
import type { Member } from "../types/trip";

type KitSection = "packing" | "route" | "sos";
type PackingCategory =
  | "wear"
  | "warmth"
  | "meds"
  | "camera"
  | "food"
  | "docs"
  | "pretrip"
  | "group";
type SosSubTab = "contacts" | "medical" | "hacks";

interface PackingItem {
  id: string;
  cat: PackingCategory;
  label: string;
  custom?: boolean;
}

const DEFAULT_PACKING_ITEMS: PackingItem[] = [
  // 1. Clothes & Layering (12)
  { id: "w1", cat: "wear", label: "Thermal Tops + Bottoms (3 pairs)" },
  { id: "w2", cat: "wear", label: "Fleece Jacket / Woolen Pullover (2x)" },
  { id: "w3", cat: "wear", label: "Heavy -15°C Down / Puffer Jacket" },
  { id: "w4", cat: "wear", label: "Fleece-Lined / Windproof Trek Pants (2x)" },
  { id: "w5", cat: "wear", label: "Underwear / Innerwear (8+ pairs)" },
  { id: "w6", cat: "wear", label: "Woolen Socks (5x) + Cotton Inner Socks (5x)" },
  { id: "w7", cat: "wear", label: "Waterproof Snow Boots (High-Grip)" },
  { id: "w8", cat: "wear", label: "Inner Fleece + Outer Waterproof Gloves" },
  { id: "w9", cat: "wear", label: "Woolen Beanie + Balaclava / Neck Gaiter" },
  { id: "w10", cat: "wear", label: "UV400 Polarized Sunglasses (Snow Glare)" },
  { id: "w11", cat: "wear", label: "Light Jacket (Delhi-Shimla Volvo AC)" },
  { id: "w12", cat: "wear", label: "Homestay Slippers / Flip-Flops + Quick-Dry Towel" },

  // 2. Warmth & Skin Care (8)
  { id: "wm1", cat: "warmth", label: "Chemical Hand Warmers (6–8 pairs)" },
  { id: "wm2", cat: "warmth", label: "Chemical Toe / Foot Warmers (4 pairs)" },
  { id: "wm3", cat: "warmth", label: "Heavy Moisturizer / Cold Cream + Vaseline" },
  { id: "wm4", cat: "warmth", label: "Sunscreen SPF 50+ PA+++ (High UV)" },
  { id: "wm5", cat: "warmth", label: "SPF Lip Balm (Apply every 2 hrs)" },
  { id: "wm6", cat: "warmth", label: "Pocket Tissues + Toilet Paper Roll" },
  { id: "wm7", cat: "warmth", label: "Wet Wipes (No-water morning wash)" },
  { id: "wm8", cat: "warmth", label: "Hand Sanitizer + Small Hot Water Bag" },

  // 3. Medicines & AMS Kit (10)
  { id: "m1", cat: "meds", label: "Diamox 250mg (AMS — consult doc)" },
  { id: "m2", cat: "meds", label: "Dolo 650 / Paracetamol (Fever/Headache)" },
  { id: "m3", cat: "meds", label: "Avomine / Ondem (Ka Loops Motion Sickness)" },
  { id: "m4", cat: "meds", label: "Combiflam / Ibuprofen (Body Pain)" },
  { id: "m5", cat: "meds", label: "ORS / Electral Packets (8–10x)" },
  { id: "m6", cat: "meds", label: "Digene / Pan-40 (Acidity / Heavy Food)" },
  { id: "m7", cat: "meds", label: "ORS + Clinician-Advised Gut Meds" },
  { id: "m8", cat: "meds", label: "Otrivin Nasal Spray + Strepsils (Dry Air)" },
  { id: "m9", cat: "meds", label: "Band-Aids, Blister Tape & Volini Spray" },
  { id: "m10", cat: "meds", label: "Pulse Oximeter (Group SpO2 Check)" },

  // 4. Camera, GoPro & Tech (10)
  { id: "c1", cat: "camera", label: "GoPro + Chest / Helmet / Stick Mount" },
  { id: "c2", cat: "camera", label: "GoPro Extra Enduro Batteries (Cold-rated)" },
  { id: "c3", cat: "camera", label: "DSLR / Mirrorless + Extra Camera Battery" },
  { id: "c4", cat: "camera", label: "High-Speed SD Cards (128GB+ x2)" },
  { id: "c5", cat: "camera", label: "20,000mAh Powerbank (Keep warm!)" },
  { id: "c6", cat: "camera", label: "Multi-Plug Spike / Extension (1 socket rooms)" },
  { id: "c7", cat: "camera", label: "Phone + Camera Fast Chargers & Cables" },
  { id: "c8", cat: "camera", label: "Zip-Lock Bags (Prevent Lens Condensation)" },
  { id: "c9", cat: "camera", label: "Microfiber Lens Cloth + Tripod" },
  { id: "c10", cat: "camera", label: "Headlamp / Torch + Earphones + Neck Pillow" },

  // 5. Tiffin & Transit Food (8)
  { id: "f1", cat: "food", label: "Mumbai → Delhi Tiffin (Thepla/Puri/Sabzi)" },
  { id: "f2", cat: "food", label: "Delhi → Mumbai Return Tiffin / Dry Snacks" },
  { id: "f3", cat: "food", label: "Dry Snacks (Chakli, Sev, Khakhra, Bhakarwadi)" },
  { id: "f4", cat: "food", label: "Mixed Dry Fruits (Almonds, Cashews, Raisins)" },
  { id: "f5", cat: "food", label: "Protein / Energy Bars + Chocolates (6–8x)" },
  { id: "f6", cat: "food", label: "Instant Coffee / Tea / Cup-Noodles" },
  { id: "f7", cat: "food", label: "Glucon-D / Tang + Candy (Altitude Sugar)" },
  { id: "f8", cat: "food", label: "Insulated Thermos Flask (1L Hot Water)" },

  // 6. Docs, Permits & Cash (6)
  { id: "d1", cat: "docs", label: "Original Aadhaar / Govt Photo ID" },
  { id: "d2", cat: "docs", label: "3x ID Photocopies + 4 Passport Photos (ILP)" },
  { id: "d3", cat: "docs", label: "Cash ₹8k–₹10k (₹100/₹200/₹500 + 4x4 buffer)" },
  { id: "d4", cat: "docs", label: "Debit/ATM Card + Offline UPI PIN Ready" },
  { id: "d5", cat: "docs", label: "Mumbai↔Delhi Train/Flight + WanderOn PDF" },
  { id: "d6", cat: "docs", label: "Travel Insurance + Emergency Contacts Note" },

  // 7. Pre-Trip To-Do (6)
  { id: "p1", cat: "pretrip", label: "Reach Delhi before 4 PM (Day 00 Volvo)" },
  { id: "p2", cat: "pretrip", label: "Book Delhi Return after 2 PM (Day 08)" },
  { id: "p3", cat: "pretrip", label: "Download Offline Google Maps (Shimla–Kaza)" },
  { id: "p4", cat: "pretrip", label: "Download Spotify Playlists & Movies Offline" },
  { id: "p5", cat: "pretrip", label: "Save Spiti App to Home Screen & Sync" },
  { id: "p6", cat: "pretrip", label: "Inform Family (No Signal Beyond Pooh/Kaza)" }
];

const PACKING_CATS: Array<{
  id: PackingCategory;
  label: string;
  Icon: typeof Shirt;
}> = [
  { id: "wear", label: "Clothes", Icon: Shirt },
  { id: "warmth", label: "Warmth", Icon: Snowflake },
  { id: "meds", label: "Meds", Icon: HeartPulse },
  { id: "camera", label: "Cam/Tech", Icon: Camera },
  { id: "food", label: "Tiffin/Food", Icon: Utensils },
  { id: "docs", label: "Docs & ₹", Icon: Wallet },
  { id: "pretrip", label: "Pre-Trip", Icon: Compass },
  { id: "group", label: "Group Gear", Icon: Users }
];

const SHARED_GROUP_GEAR: Array<{ id: string; label: string }> = [
  { id: "sg_oximeter", label: "Pulse Oximeter" },
  { id: "sg_multiplug", label: "Multi-Plug Spike Board" },
  { id: "sg_firstaid", label: "Group First-Aid + Volini" },
  { id: "sg_gopro", label: "Extra GoPro Stick / Mount" },
  { id: "sg_aux", label: "Car Aux + Offline Playlist" },
  { id: "sg_torch", label: "High-Beam Torch / Lamp" },
  { id: "sg_thermos", label: "1L Group Hot-Water Flask" },
  { id: "sg_cards", label: "UNO / Playing Cards (Nights)" }
];

interface ItineraryDay {
  day: string;
  emoji: string;
  dateLabel: string;
  title: string;
  stay: string;
  alt: string;
  signal: string;
  meals: string;
  highlights: string;
  tip: string;
  warn?: boolean;
  isTrain?: boolean;
}

const GROUP_PNRS = ["8356972282", "3009717496", "8456998359", "1009971834"] as const;

const ITINERARY_DAYS: ItineraryDay[] = [
  {
    day: "MUM",
    emoji: "🚂",
    dateLabel: "05 Feb",
    title: "Pre-Day • Mumbai → Delhi",
    stay: "Overnight Train",
    alt: "14m → 216m",
    signal: "All 4G/5G",
    meals: "Self (Pack Mumbai Tiffin!)",
    highlights: "Board train from Mumbai to New Delhi / Hazrat Nizamuddin; arrive before 4 PM on 06 Feb.",
    tip: "Carry home tiffin (Thepla/Puri-Sabzi), dry snacks, powerbank & light jacket for AC coach.",
    isTrain: true
  },
  {
    day: "D0",
    emoji: "🚌",
    dateLabel: "06 Feb",
    title: "Day 00 • Delhi → Shimla",
    stay: "Overnight Volvo",
    alt: "216m → 2,276m",
    signal: "All 4G/5G",
    meals: "Self (Reach Delhi <4 PM)",
    highlights: "Board overnight Volvo from Delhi; climbs through Punjab into Himachal hills.",
    tip: "Keep light jacket, neck pillow & water bottle handy; bus AC gets cold climbing up."
  },
  {
    day: "D1",
    emoji: "🌲",
    dateLabel: "07 Feb",
    title: "Day 01 • Shimla → Rampur",
    stay: "Rampur",
    alt: "1,005m (Sutlej Valley)",
    signal: "All 4G/5G",
    meals: "Dinner Included (Lunch self)",
    highlights: "Morning arrival in Shimla, pine forests, Sutlej river valley, apple orchards, local market.",
    tip: "Last easy-altitude day — drink 3L+ water & withdraw any remaining cash before tomorrow!"
  },
  {
    day: "D2",
    emoji: "❄️",
    dateLabel: "08 Feb",
    title: "Day 02 • Rampur → Nako → Tabo",
    stay: "Tabo",
    alt: "3,625m (Nako) → 3,280m",
    signal: "Jio / BSNL (Patchy)",
    meals: "Breakfast + Dinner",
    highlights: "Sumdo border entry, frozen Nako Lake + prayer wheels, Nako village, sharp Ka Loops hairpins.",
    tip: "Take Avomine 30m before Ka Loops! First high-altitude day — walk slow & sip ORS.",
    warn: true
  },
  {
    day: "D3",
    emoji: "🏔️",
    dateLabel: "09 Feb",
    title: "Day 03 • Tabo → Dhankar → Kaza",
    stay: "Kaza",
    alt: "3,890m (Dhankar) → 3,800m",
    signal: "Jio / BSNL only",
    meals: "Breakfast + Dinner",
    highlights: "996 AD Tabo Monastery, Dhankar cliffside fort (Spiti-Pin confluence), frozen Lingti Waterfall.",
    tip: "Lingti ice-fall path is slick with packed snow — wear high-grip snow boots & take slow steps.",
    warn: true
  },
  {
    day: "D4",
    emoji: "🌉",
    dateLabel: "10 Feb",
    title: "Day 04 • Key → Chicham → Kibber",
    stay: "Kaza",
    alt: "4,166m – 4,270m",
    signal: "Jio/BSNL (Kaza) • None at Kibber",
    meals: "Breakfast + Dinner",
    highlights: "Key Monastery murals & roof view, Chicham Bridge (Asia's highest), Kibber snow leopard & blue sheep.",
    tip: "Keep GoPro/camera batteries inside jacket pockets so -10°C wind doesn't drain them.",
    warn: true
  },
  {
    day: "D5",
    emoji: "📮",
    dateLabel: "11 Feb",
    title: "Day 05 • Langza → Komic → Hikkim",
    stay: "Kaza",
    alt: "4,400m – 4,587m (Highest!)",
    signal: "No Signal on Plateau",
    meals: "Breakfast + Dinner",
    highlights: "Langza fossils & Golden Buddha (4,400m), Komic highest village, Hikkim World's Highest Post Office.",
    tip: "Coldest day (-15°C)! Use hand & toe warmers, carry postcards & pens, watch for AMS headache.",
    warn: true
  },
  {
    day: "D6",
    emoji: "🍎",
    dateLabel: "12 Feb",
    title: "Day 06 • Kaza → Pooh → Kalpa",
    stay: "Kalpa",
    alt: "3,800m → 2,960m",
    signal: "Jio / Airtel returns",
    meals: "Breakfast + Dinner",
    highlights: "Drive back along Spiti River via Pooh & Kinnaur pine forests; Kinnaur Kailash golden sunset.",
    tip: "Altitude drops fast — thicker air & warmer evening! Great night to back up photos."
  },
  {
    day: "D7",
    emoji: "🛍️",
    dateLabel: "13 Feb",
    title: "Day 07 • Kalpa → Shimla → Delhi",
    stay: "Overnight Volvo",
    alt: "2,960m → 2,276m → Plains",
    signal: "All 4G/5G",
    meals: "Breakfast (Mall Rd self)",
    highlights: "Kinnaur pine drive to Shimla, evening Mall Road stroll, board overnight Volvo to Delhi.",
    tip: "Grab hot dinner/snacks on Mall Road before the long overnight bus stretch to Delhi."
  },
  {
    day: "D8",
    emoji: "🚂",
    dateLabel: "14 Feb",
    title: "Day 08 • Delhi (~8 AM) → Mumbai",
    stay: "Overnight Train",
    alt: "216m → 14m",
    signal: "All 4G/5G",
    meals: "Self (Pack return tiffin)",
    highlights: "Volvo arrives Delhi ~8 AM; board return train/flight to Mumbai post 2 PM.",
    tip: "Keep original ID handy, stretch legs off the bus, and check your Return PNR below!",
    isTrain: true
  },
  {
    day: "D9",
    emoji: "🏠",
    dateLabel: "15 Feb",
    title: "Day 09 • Reach Mumbai (Home)",
    stay: "Mumbai • Trip Ends",
    alt: "14m (Sea Level)",
    signal: "All 4G/5G",
    meals: "Home!",
    highlights: "Train arrives in Mumbai with full memory cards! Settle final trip balances in the app.",
    tip: "Tap Balances → Copy WhatsApp Summary to wrap up any final ₹ splits cleanly.",
    isTrain: true
  }
];

const EMERGENCY_NUMBERS = [
  { label: "WanderOn Captain/Desk", num: "+919090403075" },
  { label: "HP Police / SOS", num: "112" },
  { label: "Ambulance", num: "108" },
  { label: "Kaza CHC Hospital", num: "01906222244" },
  { label: "Reckong Peo Hospital", num: "01786222319" },
  { label: "Spiti Disaster Helpline", num: "1077" }
];

interface TripKitTabProps {
  members: Member[];
  currentUserId: string;
  currentUserName: string;
  sharedGear?: Record<string, string>;
  onToggleSharedGear?: (gearId: string, memberId: string | null) => Promise<void>;
  isDark: boolean;
}

export function TripKitTab({
  members,
  currentUserId,
  currentUserName,
  sharedGear = {},
  onToggleSharedGear,
  isDark
}: TripKitTabProps) {
  const [section, setSection] = useState<KitSection>("packing");
  const [activeCat, setActiveCat] = useState<PackingCategory>("wear");
  const [activeDayIdx, setActiveDayIdx] = useState<number>(0);
  const [showPnrs, setShowPnrs] = useState<boolean>(false);
  const [copiedPnr, setCopiedPnr] = useState<string | null>(null);
  const [pnrLegs, setPnrLegs] = useState<Record<string, "Going" | "Return">>(() => {
    try {
      const raw = localStorage.getItem("spiti_pnr_legs_v1");
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [sosTab, setSosTab] = useState<SosSubTab>("contacts");
  const [newItemText, setNewItemText] = useState("");
  const [copiedSos, setCopiedSos] = useState(false);

  const memberMap = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const todayKey = getLocalDateStr();
  const healthKey = `spiti_health_${currentUserId}_${todayKey}`;
  const [waterMl, setWaterMl] = useState<number>(0);
  const [spo2, setSpo2] = useState<string>("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(healthKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { waterMl?: number; spo2?: string };
        setWaterMl(parsed.waterMl ?? 0);
        setSpo2(parsed.spo2 ?? "");
      } else {
        setWaterMl(0);
        setSpo2("");
      }
    } catch {
      setWaterMl(0);
      setSpo2("");
    }
  }, [healthKey]);

  function saveHealth(nextWater: number, nextSpo2: string) {
    setWaterMl(nextWater);
    setSpo2(nextSpo2);
    try {
      localStorage.setItem(healthKey, JSON.stringify({ waterMl: nextWater, spo2: nextSpo2 }));
    } catch {
      // ignore
    }
  }

  const storageKey = `spiti_tripkit_v2_${currentUserId}`;

  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
  const [customItems, setCustomItems] = useState<PackingItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          checked?: Record<string, boolean>;
          custom?: PackingItem[];
        };
        setCheckedIds(parsed.checked ?? {});
        setCustomItems(parsed.custom ?? []);
      } else {
        setCheckedIds({});
        setCustomItems([]);
      }
    } catch {
      setCheckedIds({});
      setCustomItems([]);
    }
  }, [storageKey]);

  function persist(nextChecked: Record<string, boolean>, nextCustom: PackingItem[]) {
    setCheckedIds(nextChecked);
    setCustomItems(nextCustom);
    try {
      localStorage.setItem(storageKey, JSON.stringify({ checked: nextChecked, custom: nextCustom }));
    } catch {
      // ignore quota errors
    }
  }

  const allItems = useMemo(() => [...DEFAULT_PACKING_ITEMS, ...customItems], [customItems]);
  const totalCount = allItems.length;
  const doneCount = useMemo(
    () => allItems.filter((i) => checkedIds[i.id]).length,
    [allItems, checkedIds]
  );
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const visibleItems = useMemo(
    () => allItems.filter((i) => i.cat === activeCat),
    [allItems, activeCat]
  );

  function toggleItem(id: string) {
    const next = { ...checkedIds, [id]: !checkedIds[id] };
    persist(next, customItems);
  }

  function handleAddCustom(e: React.FormEvent) {
    e.preventDefault();
    const label = newItemText.trim();
    if (!label) return;
    const item: PackingItem = {
      id: `c_${Date.now()}`,
      cat: activeCat,
      label,
      custom: true
    };
    persist(checkedIds, [...customItems, item]);
    setNewItemText("");
  }

  function handleDeleteCustom(id: string) {
    const nextChecked = { ...checkedIds };
    delete nextChecked[id];
    persist(
      nextChecked,
      customItems.filter((i) => i.id !== id)
    );
  }

  function handleResetChecklist() {
    persist({}, customItems);
  }

  async function handleCopyCheckIn() {
    const firstName = currentUserName.split(" ")[0];
    const msg = `Hey! ${firstName} here — our Winter Spiti group is safe and on schedule. Mobile network is very patchy between Nako, Tabo & Kaza, so we'll message again once we hit strong signal in Kalpa/Shimla!`;
    try {
      await navigator.clipboard.writeText(msg);
      setCopiedSos(true);
      setTimeout(() => setCopiedSos(false), 2000);
    } catch {
      // ignore clipboard block
    }
  }

  const cardBg = isDark
    ? "border-slate-800/80 bg-slate-900/60"
    : "border-slate-200 bg-white shadow-sm";

  const selectedDay = ITINERARY_DAYS[activeDayIdx] ?? ITINERARY_DAYS[0];

  return (
    <div className="space-y-2.5 pb-2">
      {/* Top 3-Way Segmented Switcher */}
      <div
        className={`grid grid-cols-3 gap-1 rounded-2xl border p-1 ${
          isDark ? "border-slate-800/80 bg-slate-900/70" : "border-slate-200 bg-slate-100"
        }`}
      >
        {(
          [
            { id: "packing", label: "Packing", Icon: Backpack },
            { id: "route", label: "Route & AMS", Icon: Compass },
            { id: "sos", label: "SOS & Meds", Icon: ShieldAlert }
          ] as const
        ).map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              section === id
                ? isDark
                  ? "bg-cyan-500/20 text-cyan-300 shadow-sm"
                  : "bg-white text-slate-900 shadow-sm"
                : isDark
                ? "text-slate-400 hover:text-slate-200"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SECTION 1: HYPER-DETAILED PACKING CHECKLIST (ZERO-SCROLL VIA CATEGORY PILLS) */}
      {section === "packing" && (
        <>
          <div className={`rounded-2xl border p-3 ${cardBg}`}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">
                {currentUserName.split(" ")[0]}&apos;s Spiti Bag:{" "}
                <span className="text-cyan-600 dark:text-cyan-400 tabular-nums">
                  {doneCount}/{totalCount} Ready ({pct}%)
                </span>
              </span>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetChecklist}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-rose-400"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              )}
            </div>
            <div className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* 8 Category Pills (4x2 Symmetrical Grid — Zero Scroll) */}
            <div className="mt-2.5 grid grid-cols-4 gap-1">
              {PACKING_CATS.map(({ id, label, Icon }) => {
                const isGroup = id === "group";
                const catItems = isGroup ? SHARED_GROUP_GEAR : allItems.filter((i) => i.cat === id);
                const catDone = isGroup
                  ? SHARED_GROUP_GEAR.filter((g) => Boolean(sharedGear[g.id])).length
                  : catItems.filter((i) => checkedIds[i.id]).length;
                const active = activeCat === id;
                const allDone = catItems.length > 0 && catDone === catItems.length;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveCat(id)}
                    className={`flex flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-[10px] font-semibold transition active:scale-95 ${
                      active
                        ? isDark
                          ? "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                          : "border-slate-900 bg-slate-900 text-white"
                        : isDark
                        ? "border-slate-800 bg-slate-950/50 text-slate-300"
                        : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="flex items-center gap-1 truncate">
                      <Icon className="h-3 w-3 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    <span
                      className={`text-[9px] tabular-nums ${
                        allDone
                          ? "font-bold text-emerald-400"
                          : active
                          ? "opacity-90"
                          : "text-slate-400"
                      }`}
                    >
                      {catDone}/{catItems.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Category Items (2-Col Compact Grid) */}
          <div className={`rounded-2xl border p-2.5 ${cardBg}`}>
            {activeCat === "group" ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-cyan-600 dark:text-cyan-400">
                    Shared Group Gear (Tap to Claim)
                  </span>
                  <span className="text-[10px] text-slate-400">Synced live across all 6</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SHARED_GROUP_GEAR.map((g) => {
                    const ownerId = sharedGear[g.id];
                    const owner = ownerId ? memberMap.get(ownerId) : null;
                    const isMine = ownerId === currentUserId;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => void onToggleSharedGear?.(g.id, isMine ? null : currentUserId)}
                        className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-2 text-left text-[11px] transition active:scale-95 ${
                          owner
                            ? isMine
                              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-200"
                              : "border-cyan-500/40 bg-cyan-500/10 text-cyan-700 dark:text-cyan-200"
                            : isDark
                            ? "border-slate-800 bg-slate-950/50 text-slate-300"
                            : "border-slate-200 bg-slate-50 text-slate-700"
                        }`}
                      >
                        <span className="line-clamp-2 font-medium">{g.label}</span>
                        <span
                          className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            owner
                              ? "bg-slate-900 text-white dark:bg-slate-800"
                              : "text-slate-400"
                          }`}
                        >
                          {owner ? owner.name.split(" ")[0] : "Claim"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {visibleItems.map((item) => {
                    const checked = Boolean(checkedIds[item.id]);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-1.5 text-[11px] leading-tight transition ${
                          checked
                            ? isDark
                              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200"
                              : "border-emerald-400 bg-emerald-50 text-emerald-900"
                            : isDark
                            ? "border-slate-800 bg-slate-950/50 text-slate-200"
                            : "border-slate-200 bg-slate-50 text-slate-800"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleItem(item.id)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? "border-emerald-500 bg-emerald-500 text-slate-950"
                                : "border-slate-400 dark:border-slate-600"
                            }`}
                          >
                            {checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className={`line-clamp-2 font-medium ${checked ? "line-through opacity-75" : ""}`}>
                            {item.label}
                          </span>
                        </button>
                        {item.custom && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustom(item.id)}
                            aria-label="Remove item"
                            className="shrink-0 text-slate-400 hover:text-rose-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <form onSubmit={handleAddCustom} className="mt-2 flex gap-1.5">
                  <input
                    type="text"
                    placeholder={`Add custom ${PACKING_CATS.find((c) => c.id === activeCat)?.label} item...`}
                    value={newItemText}
                    onChange={(e) => setNewItemText(e.target.value)}
                    className={`min-w-0 flex-1 rounded-xl border px-3 py-1.5 text-xs outline-none ${
                      isDark
                        ? "border-slate-800 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500"
                        : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-500"
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={!newItemText.trim()}
                    className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                </form>
              </>
            )}
          </div>
        </>
      )}

      {/* SECTION 2: MUMBAI ↔ SPITI 2-ROW JOURNEY TIMELINE + PNR TRACKER */}
      {section === "route" && (
        <>
          <div className={`rounded-2xl border p-2.5 ${cardBg}`}>
            <div className="mb-2 flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Mumbai → Spiti → Mumbai
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowPnrs((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                    showPnrs || selectedDay.isTrain
                      ? "border-cyan-400 bg-cyan-500/15 text-cyan-600 dark:text-cyan-300"
                      : isDark
                      ? "border-slate-700 bg-slate-800 text-slate-300"
                      : "border-slate-200 bg-slate-100 text-slate-700"
                  }`}
                >
                  <Train className="h-3 w-3" />
                  PNRs ({GROUP_PNRS.length})
                </button>
                <span className="font-semibold text-cyan-600 dark:text-cyan-400">
                  {selectedDay.stay}
                </span>
              </div>
            </div>

            {/* 3-Row Visual Timeline (4 + 4 + 3) with Arrows & Traveler Emojis */}
            <div className="space-y-1.5">
              {[
                { items: ITINERARY_DAYS.slice(0, 4), offset: 0 },
                { items: ITINERARY_DAYS.slice(4, 8), offset: 4 },
                { items: ITINERARY_DAYS.slice(8, 11), offset: 8 }
              ].map((row, rowIdx) => (
                <div key={rowIdx} className="flex items-center gap-1">
                  {row.items.map((d, colIdx) => {
                    const idx = row.offset + colIdx;
                    const active = idx === activeDayIdx;
                    return (
                      <div key={d.day} className="flex min-w-0 flex-1 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveDayIdx(idx)}
                          className={`flex min-w-0 flex-1 flex-col items-center rounded-xl border py-1 text-center transition active:scale-95 ${
                            active
                              ? "border-cyan-400 bg-cyan-500/20 text-cyan-600 dark:text-cyan-300 shadow-sm"
                              : d.warn
                              ? isDark
                                ? "border-amber-500/30 bg-amber-500/5 text-amber-300"
                                : "border-amber-300 bg-amber-50 text-amber-800"
                              : isDark
                              ? "border-slate-800 bg-slate-950/50 text-slate-300"
                              : "border-slate-200 bg-slate-50 text-slate-700"
                          }`}
                        >
                          <span className="text-[11px] leading-none">{d.emoji}</span>
                          <span className="mt-0.5 text-[10px] font-extrabold leading-none">{d.day}</span>
                          <span className="mt-0.5 text-[8px] font-medium opacity-70 leading-none">{d.dateLabel}</span>
                        </button>
                        {colIdx < row.items.length - 1 && (
                          <span className="shrink-0 text-[10px] font-bold text-slate-400">→</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>

          {/* Mumbai ↔ Delhi Train & PNR Quick Tracker (Visible on Train days or when PNRs pill toggled) */}
          {(showPnrs || selectedDay.isTrain) && (
            <div className={`rounded-2xl border p-3 space-y-2 ${cardBg}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-bold text-cyan-600 dark:text-cyan-400">
                  <Train className="h-3.5 w-3.5" />
                  Mumbai ↔ Delhi Group PNRs
                </span>
                <span className="text-[10px] text-slate-400">Tap Live ↗ to check status</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {GROUP_PNRS.map((pnr) => {
                  const leg = pnrLegs[pnr];
                  return (
                    <div
                      key={pnr}
                      className={`rounded-xl border px-2 py-1.5 text-[11px] space-y-1 ${
                        isDark ? "border-slate-800 bg-slate-950/60" : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono font-bold tabular-nums">{pnr}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextLeg: "Going" | "Return" = leg === "Going" ? "Return" : "Going";
                            const next: Record<string, "Going" | "Return"> = { ...pnrLegs, [pnr]: nextLeg };
                            setPnrLegs(next);
                            try {
                              localStorage.setItem("spiti_pnr_legs_v1", JSON.stringify(next));
                            } catch {
                              // ignore
                            }
                          }}
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            leg === "Going"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                              : leg === "Return"
                              ? "bg-amber-500/15 text-amber-600 dark:text-amber-300"
                              : "bg-slate-500/15 text-slate-400"
                          }`}
                        >
                          {leg ?? "Tag Leg"}
                        </button>
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(pnr);
                            setCopiedPnr(pnr);
                            setTimeout(() => setCopiedPnr(null), 1500);
                          }}
                          aria-label={`Copy PNR ${pnr}`}
                          className="rounded-md p-1 text-slate-400 hover:text-cyan-400"
                        >
                          {copiedPnr === pnr ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        <a
                          href={`https://www.railyatri.in/pnr-status/${pnr}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Check live status for PNR ${pnr}`}
                          className="inline-flex items-center gap-0.5 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[9px] font-bold text-cyan-600 dark:text-cyan-300"
                        >
                          Live <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className={`rounded-2xl border p-3.5 space-y-2 ${cardBg}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold">
                  <MapPin className={`h-4 w-4 shrink-0 ${selectedDay.warn ? "text-amber-400" : "text-cyan-400"}`} />
                  {selectedDay.emoji} {selectedDay.title}
                </h3>
                <p className={`mt-0.5 text-[11px] font-semibold ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {selectedDay.dateLabel} • {selectedDay.alt} • {selectedDay.meals}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  selectedDay.warn
                    ? "bg-amber-500/15 text-amber-500 dark:text-amber-300"
                    : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                }`}
              >
                {selectedDay.signal}
              </span>
            </div>

            <div className={`rounded-xl border p-2.5 text-xs ${isDark ? "border-slate-800 bg-slate-950/50 text-slate-200" : "border-slate-200 bg-slate-50 text-slate-800"}`}>
              <span className="font-bold text-cyan-600 dark:text-cyan-400">Plan: </span>
              {selectedDay.highlights}
            </div>

            <div className={`rounded-xl border p-2.5 text-xs ${isDark ? "border-amber-500/30 bg-amber-500/10 text-amber-100" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
              <span className="font-bold">Pro Tip: </span>
              {selectedDay.tip}
            </div>
          </div>

          {/* Package Inclusions Reminder */}
          <div className={`rounded-2xl border p-2.5 text-[11px] ${cardBg}`}>
            <div className="font-bold text-emerald-600 dark:text-emerald-400">
              WanderOn Stack: 12 Meals + Volvo + ILP + 24×7 Oxygen
            </div>
            <p className={`mt-0.5 ${isDark ? "text-slate-400" : "text-slate-600"}`}>
              Excludes: Mumbai↔Delhi train food, highway lunches/water, monastery fees, &amp; 4×4 upgrade if heavy snow.
            </p>
          </div>
        </>
      )}

      {/* SECTION 3: SOS, MEDICINE PROTOCOL & WINTER SURVIVAL */}
      {section === "sos" && (
        <>
          <div className={`grid grid-cols-3 gap-1 rounded-xl p-1 ${isDark ? "bg-slate-950" : "bg-slate-100"}`}>
            {(
              [
                { id: "contacts", label: "SOS Numbers" },
                { id: "medical", label: "If Sick / AMS" },
                { id: "hacks", label: "Winter & Food" }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSosTab(t.id)}
                className={`rounded-lg py-1.5 text-[11px] font-bold transition ${
                  sosTab === t.id
                    ? isDark
                      ? "bg-slate-800 text-cyan-300"
                      : "bg-white text-slate-900 shadow-sm"
                    : "text-slate-400"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {sosTab === "contacts" && (
            <>
              <div className="grid grid-cols-2 gap-2">
                {EMERGENCY_NUMBERS.map((em) => (
                  <a
                    key={em.label}
                    href={`tel:${em.num}`}
                    className={`flex items-center justify-between rounded-2xl border p-2.5 transition active:scale-95 ${cardBg}`}
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                        {em.label}
                      </div>
                      <div className="mt-0.5 truncate text-xs font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                        {em.num}
                      </div>
                    </div>
                    <Phone className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                  </a>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCopyCheckIn}
                className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-xs font-bold transition active:scale-[0.99] ${
                  isDark
                    ? "bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950"
                    : "bg-slate-900 text-white"
                }`}
              >
                <Copy className="h-4 w-4" />
                {copiedSos ? "Copied Check-In Message!" : "Copy Family Check-In Message"}
              </button>
            </>
          )}

          {sosTab === "medical" && (
            <div className="space-y-2">
              {/* Daily Hydration & SpO2 Quick-Check with Live Altitude Feedback */}
              {(() => {
                const spo2Num = parseInt(spo2, 10);
                const hasSpo2 = Number.isFinite(spo2Num) && spo2Num > 0 && spo2Num <= 100;
                const spo2Status = !hasSpo2
                  ? null
                  : spo2Num >= 90
                  ? { label: "≥90% • Watch symptoms", cls: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-300" }
                  : spo2Num >= 80
                  ? { label: "80–89% • Check AMS signs", cls: "bg-amber-500/15 text-amber-600 dark:text-amber-300" }
                  : { label: "<80% • Seek O2 & help", cls: "bg-rose-500/20 text-rose-600 dark:text-rose-300" };
                const waterPct = Math.min(100, Math.round((waterMl / 3500) * 100));

                return (
                  <div className={`rounded-2xl border p-2.5 text-[11px] space-y-2 ${cardBg}`}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-cyan-600 dark:text-cyan-400 tabular-nums">
                          💧 {(waterMl / 1000).toFixed(2)}L / 3.5L
                        </span>
                        {waterMl > 0 && (
                          <button
                            type="button"
                            onClick={() => saveHealth(Math.max(0, waterMl - 250), spo2)}
                            aria-label="Subtract 250ml"
                            className={`rounded-lg border px-1.5 py-0.5 font-bold ${
                              isDark ? "border-slate-700 bg-slate-800 text-slate-300" : "border-slate-200 bg-slate-100 text-slate-700"
                            }`}
                          >
                            -
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => saveHealth(Math.min(5000, waterMl + 250), spo2)}
                          className="rounded-lg bg-cyan-500/20 px-2 py-0.5 font-bold text-cyan-600 dark:text-cyan-300"
                        >
                          +250ml
                        </button>
                        {waterMl > 0 && (
                          <button
                            type="button"
                            onClick={() => saveHealth(0, spo2)}
                            className="text-[10px] font-semibold text-slate-400 hover:text-rose-400"
                          >
                            Reset
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="font-semibold text-slate-400">SpO2</span>
                        <input
                          type="number"
                          inputMode="numeric"
                          min="40"
                          max="100"
                          placeholder="94"
                          value={spo2}
                          onChange={(e) => saveHealth(waterMl, e.target.value)}
                          className={`w-11 rounded-lg border px-1 py-0.5 text-center font-bold tabular-nums outline-none ${
                            isDark ? "border-slate-800 bg-slate-950 text-slate-100" : "border-slate-200 bg-slate-50 text-slate-900"
                          }`}
                        />
                        {spo2Status && (
                          <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${spo2Status.cls}`}>
                            {spo2Status.label}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={`h-1.5 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all"
                        style={{ width: `${waterPct}%` }}
                      />
                    </div>
                  </div>
                );
              })()}

              <div className={`rounded-2xl border p-3 ${isDark ? "border-amber-500/30 bg-amber-500/10" : "border-amber-300 bg-amber-50"}`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Mild AMS (Headache, Mild Nausea, Fatigue)</span>
                </div>
                <p className={`mt-1 text-[11px] ${isDark ? "text-amber-100/90" : "text-amber-950"}`}>
                  Stop ascending, drink 1L water + <strong>ORS</strong>, rest warm, take <strong>Dolo 650</strong> (headache) or prescribed <strong>Diamox 250mg</strong>, check SpO2 on oximeter.
                </p>
              </div>

              <div className={`rounded-2xl border p-3 ${isDark ? "border-rose-500/30 bg-rose-500/10" : "border-rose-300 bg-rose-50"}`}>
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                  <Stethoscope className="h-4 w-4 shrink-0" />
                  <span>Emergency Signs (Any SpO2 — Descend Immediately!)</span>
                </div>
                <p className={`mt-1 text-[11px] ${isDark ? "text-rose-100/90" : "text-rose-950"}`}>
                  <strong>Confusion, loss of coordination (stumbling), or breathlessness at rest</strong> (or SpO2 &lt; 80%) = medical emergency. Alert Team Captain, use <strong>24×7 Oxygen</strong>, and <strong>DESCEND at once</strong>.
                </p>
              </div>

              <div className={`rounded-2xl border p-3 text-[11px] ${cardBg}`}>
                <div className="font-bold text-cyan-600 dark:text-cyan-400">Quick Symptom Guidance</div>
                <p className={`mt-1 ${isDark ? "text-slate-300" : "text-slate-700"}`}>
                  <strong>Ka Loops Nausea:</strong> Avomine 30m before drive • <strong>Loose Stools:</strong> Prioritize ORS hydration (seek clinician advice before antibiotics) • <strong>Dry Nose:</strong> Vaseline / saline spray.
                </p>
              </div>
            </div>
          )}

          {sosTab === "hacks" && (
            <div className="space-y-2">
              <div className={`rounded-2xl border p-3 space-y-1.5 text-[11px] ${cardBg}`}>
                <div className="font-bold text-cyan-600 dark:text-cyan-300">-15°C Tech &amp; Cash Hacks</div>
                <p><strong>1. Battery Freeze:</strong> Sleep with phone, GoPro batteries &amp; powerbank inside your sleeping bag/jacket.</p>
                <p><strong>2. Lens Fog:</strong> Put camera in a sealed zip-lock bag before entering warm rooms from -10°C outdoors.</p>
                <p><strong>3. 4×4 &amp; Cash:</strong> Carry ₹3k–₹4k extra cash in case snow forces a 4×4 upgrade over Tempo Traveller.</p>
              </div>

              <div className={`rounded-2xl border p-3 text-[11px] ${cardBg}`}>
                <div className="font-bold text-emerald-600 dark:text-emerald-400">Must-Try Local Spiti Food</div>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                  <div><strong>Thukpa:</strong> Hot noodle soup</div>
                  <div><strong>Siddu:</strong> Stuffed steamed bread</div>
                  <div><strong>Tingmo:</strong> Fluffy bun + curry</div>
                  <div><strong>Churpe:</strong> Traditional yak cheese</div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
