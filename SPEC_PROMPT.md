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
