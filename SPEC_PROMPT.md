# SPITI LEDGER v2 — LOCAL-FIRST DYNAMIC GROUP EXPENSE & TRIP COLLECTION PWA

## 1. Core Architecture & Local-First Mandate
- **Local-First Execution:** Every read, write, edit, and delete MUST commit immediately to local browser storage (`localStorage` + Firestore IndexedDB `persistentLocalCache`) with zero network blocking. The app must function 100% identically offline on mountain networks or localhost, syncing to Firestore (`GP_SPT_expenses`) opportunistically in the background.
- **Single-Collection Schema (`GP_SPT_expenses`):**
  - `trip_meta` (`docType: "meta"`): Dynamic `members` array (2..N members, default 5), `packageTiers` (`2-Sharing`, `3-Sharing`, `Custom`), `budgetPaise`, `tripName`, `currency: "INR"`.
  - `exp_<epochMs>_<rand4>` (`docType: "expense"`): On-trip expenses.
  - `stl_<epochMs>_<rand4>` (`docType: "settlement"`): Member-to-member debt settlements.
  - `kit_<epochMs>_<rand4>` (`docType: "kitty"`): Common cash pool contributions.
  - `col_<epochMs>_<rand4>` (`docType: "collection"`): Part-by-part trip package & ticket installment payments.

## 2. Dynamic N-Member Group Support (Default 5+)
- Support **any number of travelers** (defaulting to 5 members, with 1-tap **Add Member** and **Remove Member** in Settings).
- Safeguard removal: prevent removing a member if they have existing expenses/installments, or clearly warn/preserve historical names in ledger lookups.
- All split modes (`Equal`, `Exact ₹`, `Shares`, `Personal`), `Who are you?` switcher, `Balances`, `Insights`, and `Trip Pool` dynamically adapt to `N` members.

## 3. Trip Collection, Sharing Tiers (2-Sharing / 3-Sharing) & Part-by-Part Installments
- **Configurable Sharing Tiers:**
  - Define package rates for `2-Sharing` (twin room), `3-Sharing` (triple room), and `Custom` per-person overrides.
  - Each member stores:
    - `sharingTier`: `"2-sharing" | "3-sharing" | "custom"`
    - `customPackagePaise`: optional override when `sharingTier === "custom"`
    - `ticketPaise`: individual train/flight/Volvo ticket cost (in integer paise)
- **Per-Member Collection Ledger:**
  - `totalDuePaise = packagePaise(member) + ticketPaise`
  - `paidPaise = sum(collections where memberId === member.id)`
  - `remainingPaise = totalDuePaise - paidPaise` (supports overpaid/credit display if `remainingPaise < 0`)
  - Visual progress bar (`Paid / Total Due`) per traveler.
- **Part-by-Part Installment Flow:**
  - 1-tap **"+ Add Installment"** per member (or quick form at top of Pool tab) with amount (₹), payment mode (`UPI` | `Cash` | `Bank`), date, and note (e.g., `Booking Advance`, `Train Ticket`, `2nd Installment`, `Final Balance`).
  - Full chronological installment history with delete support.
  - **WhatsApp Collection Reminder:** 1-click formatted summary showing who has paid how much and pending balances.

## 4. Verification & Quality Gates
- Integer-paise math across all `N`-member splits, debt simplification, and part-by-part collection balances.
- Unit tests (`vitest`) covering 5-member splits, 2-sharing/3-sharing calculations, and partial installment tracking.
- Production TypeScript + Vite PWA build (`tsc -b && vite build`) with zero errors and responsive 375px mobile verification.

## 5. Common Group Ticket Pool & Auto-Split (Going + Return)
- **Single Common Input for Tickets:** Instead of entering ticket prices per person, store `groupGoingTicketPaise` (default `785000` = ₹7,850) and `groupReturnTicketPaise` (default `0` = not booked yet) in `trip_meta.packageTiers`.
- **Automatic Equal Split Across N Members:** Split both totals equally across all `N` members using `computeEqualSplits` (integer-paise remainder-safe).
- **GST Exclusion & Lumpsum Subtraction:** 5% GST applies **only** to room-sharing packages, never to common tickets. The Organizer Pool subtracts `groupGoingTicketPaise + groupReturnTicketPaise` from total lumpsum collected to show net cash available for the tour package.

## 6. v3 Production-Grade Upgrades (Local-First, PIN Security, 1-Glance UI & Live Verification)
- **Clean Slate Defaults:** Zero pre-filled package prices, ticket prices, or dummy transactions. Default `twoSharingPaise: 0`, `threeSharingPaise: 0`, `gstPercent: 5`, `groupGoingTicketPaise: 0`, `groupReturnTicketPaise: 0`, `budgetPaise: 0`. The organizer enters all rates and tickets cleanly.
- **4-Digit PIN per Traveler (Optional/Self-Set):**
  - Each member can set, change, or clear a 4-digit PIN (stored as SHA-256 hash in `pinHash`, never plaintext).
  - Selecting a traveler in **"Who are you?"** prompts for their 4-digit PIN if set, or offers a 1-tap **"Set 4-Digit PIN"** setup when switching for the first time.
- **Sync Status Accuracy (Never Stuck on `Syncing...`):**
  - Local-first writes commit immediately to `localStorage` + UI state.
  - Background Firestore sync clears pending status on success; if cloud rules reject or network is offline, status accurately shows `Offline • Saved Locally` or `Local Saved • Sync Pending` (never spinning infinitely).
- **1-Glance Executive UI:**
  - High-contrast Himalayan dark glassmorphic aesthetic with scannable hero KPI strips, clear formula pills (`Pkg + GST + Tickets = Total`), progress bars, and minimal text clutter.
- **Live E2E Verification & Cleanup:**
  - Verify live on `https://gaurav-m-patil.github.io/Spiti_Trip_Plan/` with real test entries across `Add`, `Pool`, `Balances`, `Ledger`, and `Settings`, confirm `Online • Synced` in Firestore, and delete all test entries afterward so the user starts with a clean production app.

## 7. Enterprise-Grade PIN Onboarding & Strict Per-User Settings Isolation (Local-First)
- **Mandatory Demo PIN + First-Login Change:**
  - Every traveler starts with a hashed demo 4-digit PIN (`1234`, `mustChangePin: true`).
  - On first login, the user enters the demo PIN (`1234`), is immediately required to set a new personal 4-digit PIN (cannot reuse `1234`, confirmed twice, no skip), and `mustChangePin` flips to `false`.
  - All subsequent logins require their personal 4-digit PIN.
- **Strict Per-User Settings Isolation:**
  - Opening **Settings** only exposes the **currently logged-in traveler's** own profile (`Name`, `Initials`, `My UPI ID`, `Change My 4-Digit PIN`). Other travelers' settings, UPI IDs, and PIN controls are never visible or editable.
  - Trip-wide admin controls (**Add/Remove Traveler**, **Trip Budget**, **Reset Defaults**) are restricted to the **Organizer** role (`m1` / Gaurav).
- **Local-First Execution:**
  - PIN changes, profile updates, and stale pending-queue flushes execute locally-first in `localStorage` and sync opportunistically to Firestore (`GP_SPT_expenses`).

## 8. Admin-Only Pre-Trip Gate (Until 5 Feb 2027) & Announcement Ribbon (Local-First)
- **Role-Based Date Gate (`EXPENSE_UNLOCK_DATE = "2027-02-05"`):**
  - Only **Admin (`Gaurav`, `role === "organizer"`)** can add, edit, or delete expenses, settlements, pool rates, and installments before **5 Feb 2027**.
  - All other travelers (`Anjali`, `Minal`, `Namrata`, `Ashutosh`) can view all balances, pool status, ledger, and insights, and manage their own profile/PIN, but **cannot** add/edit/delete entries until `YYYY-MM-DD >= "2027-02-05"`.
- **Announcement Ribbon:**
  - Display a sleek, high-contrast news/announcement ribbon below the header before `2027-02-05`: *"Pre-Trip Mode • Expense logging opens for everyone on 5 Feb 2027 (Admin: Gaurav)"*.
- **Security & Clean State:**
  - All PINs remain SHA-256 hashed (`pinHash`, demo PIN `1234`, `mustChangePin: true`).
  - Only Admin (`Gaurav`) has access to **Reset Defaults** and **Organizer Trip Controls**; other travelers only have **Refresh App** and their own private profile settings.

## 9. Cross-Device PIN Sync, Timestamp-Aware Merge & Auto-Flush (Local-First)
- **Timestamp-Aware `trip_meta` Merge:**
  - Never let a stale local pending `trip_meta` block a newer `trip_meta` from Firestore. When `!snap.metadata.fromCache`, compare `server.updatedAt` vs `local.updatedAt`: if server is newer or equal, adopt server `trip_meta` (including updated `pinHash` and `mustChangePin`) and clear `trip_meta` from the pending queue.
- **Automatic Pending Queue Flush on Reconnect:**
  - Whenever Firestore comes online (`!snap.metadata.fromCache`), automatically reconcile/flush any remaining `localPendingIds` (clearing IDs already present on server, and pushing genuinely unsynced local docs) so `Syncing (N)...` never stays stuck across reloads.
- **Live Member Lookup in PIN Modal:**
  - `WhoAreYouModal` must store only `selectedMemberId` and resolve the live `Member` from `members` on every render so background `onSnapshot` updates (such as a newly synced `pinHash`) apply immediately without requiring a modal reopen.

## 10. Atomic Per-Member & Partial `trip_meta` Merge (Zero Cross-Device PIN Overwrites)
- **Root Cause Eliminated:** Never overwrite the full `members` array on `trip_meta` from a stale client cache when updating a single member's PIN/profile or `packageTiers`.
- **Server-Read-Modify-Write Merge:**
  - `updateMemberInMeta(memberId, patch)` and `updatePackageTiersInMeta(packageTiers)` update `localStorage` immediately (local-first), then fetch the latest `trip_meta` from Firestore (`getDocFromServer`), apply **only** the targeted member's patch or `packageTiers` on top of the server's `members`, and write back — guaranteeing another device's `pinHash` or `mustChangePin` is never overwritten.
- **Verification Gate:** Must be verified in a clean Incognito-like session (empty storage) confirming `Gaurav` shows `PIN Active` and unlocks with `5588` without triggering `1st Login` or `Change Your Demo PIN`.

## 11. Per-Expense Ownership Lock (Local-First)
- **Strict Creator/Owner Edit & Delete:**
  - Only the individual who logged an expense (`expense.loggedBy === currentUser.id`, or `expense.paidBy === currentUser.id` for personal expenses) can **edit** or **delete** that expense.
  - Other travelers can **view** all group expenses in Ledger, Balances, and Insights, but Edit/Delete controls are hidden on entries they do not own, and mutation handlers reject unauthorized edits/deletes.
  - Combined with the pre-trip gate (`EXPENSE_UNLOCK_DATE = "2027-02-05"`), non-admin travelers cannot log or modify any expenses before `2027-02-05`, and from `2027-02-05` onward each traveler can only edit/delete their own expenses.

## 12. Enterprise v4 — Atomic Transactions, Unified Analytics & Bundle Optimization (Local-First)
- **Atomic `runTransaction` Updates:** `updateMemberInMeta` and `saveTripMeta` use Firestore `runTransaction` (with local-first `localStorage` commit first) so concurrent PIN/profile updates never race or overwrite each other.
- **Admin Single-Member PIN Reset:** Organizer (`Gaurav`) can reset any individual traveler's PIN back to demo PIN `1234` (`mustChangePin: true`) without affecting anyone else's PIN or trip rates.
- **Unified Pool + On-Trip Math:**
  - `InsightsTab` displays **All-In Spiti Total** (`Package + 5% GST + Tickets + On-Trip Group Spend`) and **True Cost Per Person**.
  - `BalancesTab` includes an optional **"Include Pool Dues"** toggle to combine pending Pool balances + On-Trip splits into minimum transfers (crediting Organizer `m1` for unpaid Pool dues).
  - **Cash Burn Alert:** Warns when cumulative `Cash` spend exceeds `Common Kitty` pooled cash.
- **Privacy, Notes & PWA Polish:**
  - `personal` expenses (`splitMode === "personal"`) are visible **only** to the creator (`loggedBy === currentUser.id`) in `LedgerTab`.
  - Optional `note` field on `ExpenseDoc` (displayed cleanly in `LedgerTab`).
  - Dismissible **Install Offline App** banner when not in standalone PWA mode.
- **Performance:** Code-split `BalancesTab`, `TripPoolTab`, `LedgerTab`, `InsightsTab`, and `SettingsDrawer` via `React.lazy` + `Suspense`, and separate `firebase` + `lucide-react` into `manualChunks` in `vite.config.ts`.

## 13. Enterprise v4.1 — Crisp Alpine Light Mode & Previewable Pre-Trip Add Tab (Local-First)
- **Crisp Alpine Light Mode:**
  - Replace washed-out `*-300`/`*-400` text and `border-white/10` dividers with high-contrast `*-700`/`*-800` text, `border-slate-200` dividers, and subtle sky/slate surfaces when `isDark === false` across `App`, `AddExpenseTab`, `TripPoolTab`, `BalancesTab`, `InsightsTab`, `SettingsDrawer`, and `WhoAreYouModal`.
- **Previewable Add Expense Tab Before 5 Feb 2027:**
  - Non-admin travelers can open and interact with the full **Add Expense** tab (amount, quick chips, split modes, categories) before `2027-02-05`.
  - Tapping **Save** when `!canEdit` does not commit any write and displays a clear message: *"Entries can be logged from 5 Feb 2027 (Admin: Gaurav)"*.

## 14. Enterprise v4.2 — Calm Paper Light Mode (Zero Neon/Blue Glare, High Readability)
- **Warm Neutral Canvas & Crisp Cards:** Use `#f7f8fa` warm neutral background with pure `#ffffff` cards, `border-slate-200` hairline borders, and soft shadows (`shadow-xs`) — removing all bright sky-blue/cyan gradients in Light Mode.
- **High-Contrast Ink Typography:** Primary figures and headings in `text-slate-900`, secondary labels in `text-slate-600`, and restrained `teal-700` / `emerald-700` / `amber-700` / `rose-700` semantic accents (zero unprefixed `*-300`/`*-400` neon colors in Light Mode).
- **Accessible Primary CTAs & Active Pills:** Use high-contrast `bg-slate-900 text-white` or `bg-teal-700 text-white` for primary actions and active segmented controls in Light Mode, preserving the Himalayan Dark Mode untouched.
