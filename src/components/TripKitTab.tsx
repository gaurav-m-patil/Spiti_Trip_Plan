import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Backpack,
  BatteryCharging,
  Check,
  Compass,
  Copy,
  HeartPulse,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  ShieldAlert,
  Shirt,
  Smartphone,
  Trash2,
  Utensils,
  Wallet
} from "lucide-react";

type KitSection = "packing" | "route" | "sos";
type PackingCategory = "wear" | "meds" | "docs" | "tech" | "snacks" | "pretrip";

interface PackingItem {
  id: string;
  cat: PackingCategory;
  label: string;
  custom?: boolean;
}

const DEFAULT_PACKING_ITEMS: PackingItem[] = [
  // Wear (8)
  { id: "w1", cat: "wear", label: "Thermal Top & Bottom (2x)" },
  { id: "w2", cat: "wear", label: "Heavy Down / Puffer Jacket" },
  { id: "w3", cat: "wear", label: "Fleece / Sweater Layer" },
  { id: "w4", cat: "wear", label: "Waterproof Snow Gloves" },
  { id: "w5", cat: "wear", label: "Woolen Socks (4+ pairs)" },
  { id: "w6", cat: "wear", label: "Snow Boots / Grip Shoes" },
  { id: "w7", cat: "wear", label: "Woolen Cap + Neck Gaiter" },
  { id: "w8", cat: "wear", label: "UV400 Polarized Sunglasses" },

  // Meds & AMS (8)
  { id: "m1", cat: "meds", label: "Diamox (AMS Tablets)" },
  { id: "m2", cat: "meds", label: "ORS / Electral Packets (6x)" },
  { id: "m3", cat: "meds", label: "Paracetamol + Pain Relief" },
  { id: "m4", cat: "meds", label: "Motion Sickness (Avomine)" },
  { id: "m5", cat: "meds", label: "Lip Balm SPF + Cold Cream" },
  { id: "m6", cat: "meds", label: "Sunscreen SPF 50+" },
  { id: "m7", cat: "meds", label: "Band-Aids & Blister Tape" },
  { id: "m8", cat: "meds", label: "Pulse Oximeter (Group)" },

  // Docs & Money (6)
  { id: "d1", cat: "docs", label: "Original Aadhaar / Govt ID" },
  { id: "d2", cat: "docs", label: "2x ID Photocopies + Photos" },
  { id: "d3", cat: "docs", label: "Cash ₹6k–₹8k (₹100/₹500)" },
  { id: "d4", cat: "docs", label: "Debit / ATM Card" },
  { id: "d5", cat: "docs", label: "Train / Flight Tickets PDF" },
  { id: "d6", cat: "docs", label: "Hotel & Permit Confirmations" },

  // Tech & Cold (6)
  { id: "t1", cat: "tech", label: "20,000mAh Powerbank" },
  { id: "t2", cat: "tech", label: "Fast Charger + Cables" },
  { id: "t3", cat: "tech", label: "Offline Google Maps Saved" },
  { id: "t4", cat: "tech", label: "Small Torch / Headlamp" },
  { id: "t5", cat: "tech", label: "Earphones + Tripod" },
  { id: "t6", cat: "tech", label: "Zip-Lock Bags (Phone/Dry)" },

  // Snacks (6)
  { id: "s1", cat: "snacks", label: "Dry Fruits & Trail Mix" },
  { id: "s2", cat: "snacks", label: "Protein / Energy Bars" },
  { id: "s3", cat: "snacks", label: "Chocolates / Glucose" },
  { id: "s4", cat: "snacks", label: "Instant Coffee / Tea Sachets" },
  { id: "s5", cat: "snacks", label: "Insulated Thermos Flask" },
  { id: "s6", cat: "snacks", label: "Wet Wipes & Sanitizer" },

  // Pre-Trip To-Do (6)
  { id: "p1", cat: "pretrip", label: "Download Offline Spiti Map" },
  { id: "p2", cat: "pretrip", label: "Enable International/UPI PIN" },
  { id: "p3", cat: "pretrip", label: "Inform Family (Low Network)" },
  { id: "p4", cat: "pretrip", label: "Save Spiti App to Home Screen" },
  { id: "p5", cat: "pretrip", label: "Check Kaza (-15°C) Forecast" },
  { id: "p6", cat: "pretrip", label: "Withdraw Cash Before Shimla" }
];

const PACKING_CATS: Array<{
  id: PackingCategory;
  label: string;
  Icon: typeof Shirt;
}> = [
  { id: "wear", label: "Wear", Icon: Shirt },
  { id: "meds", label: "Meds/AMS", Icon: HeartPulse },
  { id: "docs", label: "Docs & ₹", Icon: Wallet },
  { id: "tech", label: "Tech", Icon: Smartphone },
  { id: "snacks", label: "Snacks", Icon: Utensils },
  { id: "pretrip", label: "Pre-Trip", Icon: Compass }
];

const SPITI_STOPS = [
  { name: "Shimla", alt: "2,276m", signal: "All 4G/5G", note: "Last big city ATMs & gear", warn: false },
  { name: "Kalpa / Peo", alt: "2,960m", signal: "Jio / Airtel", note: "Last reliable ATM (Reckong Peo)", warn: false },
  { name: "Nako", alt: "3,625m", signal: "Jio / BSNL", note: "First high-altitude AMS zone", warn: true },
  { name: "Tabo", alt: "3,280m", signal: "Jio / BSNL", note: "Monastery stop, cold nights", warn: false },
  { name: "Kaza", alt: "3,800m", signal: "Jio / BSNL", note: "Base camp • ATM often empty", warn: true },
  { name: "Komic / Hikkim", alt: "4,587m", signal: "No Signal", note: "Extreme cold (-15°C) • Stay warm", warn: true }
];

const EMERGENCY_NUMBERS = [
  { label: "HP Police / SOS", num: "112" },
  { label: "Ambulance", num: "108" },
  { label: "Kaza Hospital", num: "01906222244" },
  { label: "Peo Hospital", num: "01786222244" }
];

interface TripKitTabProps {
  currentUserId: string;
  currentUserName: string;
  isDark: boolean;
}

export function TripKitTab({ currentUserId, currentUserName, isDark }: TripKitTabProps) {
  const [section, setSection] = useState<KitSection>("packing");
  const [activeCat, setActiveCat] = useState<PackingCategory>("wear");
  const [newItemText, setNewItemText] = useState("");
  const [copiedSos, setCopiedSos] = useState(false);

  const storageKey = `spiti_tripkit_v1_${currentUserId}`;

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
    const msg = `Hey! ${firstName} here — our Winter Spiti group is safe and on schedule. Mobile network is patchy beyond Pooh/Kaza, so we'll message again once we hit strong signal!`;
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

  return (
    <div className="space-y-3 pb-2">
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
            { id: "sos", label: "SOS & Tips", Icon: ShieldAlert }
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

      {/* SECTION 1: ZERO-SCROLL PACKING CHECKLIST */}
      {section === "packing" && (
        <>
          {/* Progress Header */}
          <div className={`rounded-2xl border p-3 ${cardBg}`}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">
                {currentUserName.split(" ")[0]}&apos;s Bag:{" "}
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
            <div className={`mt-2 h-2 w-full overflow-hidden rounded-full ${isDark ? "bg-slate-800" : "bg-slate-200"}`}>
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>

            {/* 6 Category Pills (3x2 Grid — Zero Scroll) */}
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {PACKING_CATS.map(({ id, label, Icon }) => {
                const catItems = allItems.filter((i) => i.cat === id);
                const catDone = catItems.filter((i) => checkedIds[i.id]).length;
                const active = activeCat === id;
                const allDone = catItems.length > 0 && catDone === catItems.length;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveCat(id)}
                    className={`flex items-center justify-between rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition active:scale-95 ${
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
                      className={`ml-1 shrink-0 text-[10px] tabular-nums ${
                        allDone
                          ? "text-emerald-400 font-bold"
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

          {/* Active Category Items (2-Col Compact Grid — Fits Without Scroll) */}
          <div className={`rounded-2xl border p-3 ${cardBg}`}>
            <div className="grid grid-cols-2 gap-1.5">
              {visibleItems.map((item) => {
                const checked = Boolean(checkedIds[item.id]);
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-1 rounded-xl border px-2 py-2 text-[11px] transition ${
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
                      <span className={`truncate font-medium ${checked ? "line-through opacity-75" : ""}`}>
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

            {/* Quick Add Custom Item */}
            <form onSubmit={handleAddCustom} className="mt-2.5 flex gap-1.5">
              <input
                type="text"
                placeholder={`Add custom ${PACKING_CATS.find((c) => c.id === activeCat)?.label} item...`}
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                className={`min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs outline-none ${
                  isDark
                    ? "border-slate-800 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus:border-cyan-500"
                    : "border-slate-200 bg-slate-50 text-slate-900 placeholder:text-slate-400 focus:border-cyan-500"
                }`}
              />
              <button
                type="submit"
                disabled={!newItemText.trim()}
                className="inline-flex items-center gap-1 rounded-xl bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" /> Add
              </button>
            </form>
          </div>
        </>
      )}

      {/* SECTION 2: WINTER SPITI ROUTE, ALTITUDE & NETWORK MAP */}
      {section === "route" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {SPITI_STOPS.map((stop) => (
              <div key={stop.name} className={`rounded-2xl border p-2.5 ${cardBg}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="flex items-center gap-1 truncate text-xs font-bold">
                    <MapPin className={`h-3 w-3 shrink-0 ${stop.warn ? "text-amber-400" : "text-cyan-400"}`} />
                    {stop.name}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums ${
                      stop.warn
                        ? "bg-amber-500/15 text-amber-500 dark:text-amber-300"
                        : "bg-cyan-500/10 text-cyan-600 dark:text-cyan-300"
                    }`}
                  >
                    {stop.alt}
                  </span>
                </div>
                <div className={`mt-1 text-[10px] font-semibold ${isDark ? "text-emerald-400" : "text-emerald-700"}`}>
                  Signal: {stop.signal}
                </div>
                <div className={`mt-0.5 text-[10px] leading-tight ${isDark ? "text-slate-400" : "text-slate-600"}`}>
                  {stop.note}
                </div>
              </div>
            ))}
          </div>

          {/* AMS Quick Protocol */}
          <div className={`rounded-2xl border p-3 ${isDark ? "border-amber-500/30 bg-amber-500/10" : "border-amber-300 bg-amber-50"}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>AMS (Altitude Sickness) Golden Rules</span>
            </div>
            <ul className={`mt-1.5 space-y-1 text-[11px] ${isDark ? "text-amber-100/90" : "text-amber-950"}`}>
              <li>• Drink 3–4L water/day + ORS; avoid alcohol above 3,000m.</li>
              <li>• Walk slow in Nako &amp; Kaza; rest on arrival day.</li>
              <li>• Severe headache + nausea + dizziness = descend immediately.</li>
            </ul>
          </div>
        </>
      )}

      {/* SECTION 3: OFFLINE SOS & WINTER SURVIVAL TIPS */}
      {section === "sos" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {EMERGENCY_NUMBERS.map((em) => (
              <a
                key={em.label}
                href={`tel:${em.num}`}
                className={`flex items-center justify-between rounded-2xl border p-3 transition active:scale-95 ${cardBg}`}
              >
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    {em.label}
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                    {em.num}
                  </div>
                </div>
                <Phone className="h-4 w-4 shrink-0 text-rose-500" />
              </a>
            ))}
          </div>

          <div className={`rounded-2xl border p-3 space-y-2 ${cardBg}`}>
            <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-300">
              <BatteryCharging className="h-4 w-4" />
              <span>-15°C Winter Spiti Survival Hacks</span>
            </div>
            <div className={`space-y-1.5 text-[11px] ${isDark ? "text-slate-300" : "text-slate-700"}`}>
              <p><strong>1. Battery Freeze:</strong> Sleep with your phone &amp; powerbank inside your jacket/blanket — cold drains Li-ion fast.</p>
              <p><strong>2. Cash &amp; ATMs:</strong> Kaza ATM often has no cash or power in winter. Carry ₹6k–₹8k cash from Shimla/Reckong Peo.</p>
              <p><strong>3. Frozen Water:</strong> Homestay pipes freeze overnight; use bucket hot water &amp; keep wet wipes handy.</p>
            </div>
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
    </div>
  );
}
