import type {
  ExpenseDoc,
  KittyContributionDoc,
  Member,
  MemberBalance,
  MemberCollectionStatus,
  PackageTiersConfig,
  SettlementDoc,
  SimplifiedTransfer,
  TripCollectionDoc
} from "../types/trip";

/**
 * Splits `amountPaise` equally among `participantIds` in deterministic order.
 * Any odd-paisa remainder is distributed +1 paisa to the first `remainder` participants.
 */
export function computeEqualSplits(
  amountPaise: number,
  participantIds: string[]
): Record<string, number> {
  if (amountPaise <= 0 || participantIds.length === 0) return {};
  const n = participantIds.length;
  const base = Math.floor(amountPaise / n);
  const remainder = amountPaise % n;
  const splits: Record<string, number> = {};

  participantIds.forEach((id, idx) => {
    splits[id] = base + (idx < remainder ? 1 : 0);
  });

  return splits;
}

/**
 * Splits `amountPaise` proportionally by `shares` using the largest-remainder (Hamilton) method
 * so the sum of splits is guaranteed to equal `amountPaise`.
 */
export function computeShareSplits(
  amountPaise: number,
  shares: Record<string, number>
): Record<string, number> {
  if (amountPaise <= 0) return {};
  const entries = Object.entries(shares).filter(([, w]) => Number.isFinite(w) && w > 0);
  const totalWeight = entries.reduce((acc, [, w]) => acc + w, 0);
  if (totalWeight <= 0) return {};

  const rows = entries.map(([id, weight], idx) => {
    const exact = (amountPaise * weight) / totalWeight;
    const floorVal = Math.floor(exact);
    return {
      id,
      idx,
      floorVal,
      frac: exact - floorVal
    };
  });

  let remaining = amountPaise - rows.reduce((acc, r) => acc + r.floorVal, 0);
  const byFrac = [...rows].sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : a.idx - b.idx));

  for (let i = 0; i < remaining; i++) {
    byFrac[i % byFrac.length].floorVal += 1;
  }

  const splits: Record<string, number> = {};
  for (const r of rows) {
    splits[r.id] = r.floorVal;
  }
  return splits;
}

/**
 * Computes per-member totals and net balances in integer paise.
 * Guarantees `sum(netPaise) === 0` across all members.
 */
export function computeMemberBalances(
  members: Member[],
  expenses: ExpenseDoc[],
  settlements: SettlementDoc[],
  kittyContributions: KittyContributionDoc[] = []
): {
  balances: MemberBalance[];
  totalGroupSpendPaise: number;
  totalPersonalSpendPaise: number;
  kittyTotalInPaise: number;
  kittySpentPaise: number;
  kittyRemainingPaise: number;
} {
  const map = new Map<string, MemberBalance>();
  for (const member of members) {
    map.set(member.id, {
      member,
      totalPaidPaise: 0,
      fairSharePaise: 0,
      personalSpendPaise: 0,
      settledPaidPaise: 0,
      settledReceivedPaise: 0,
      kittyContributedPaise: 0,
      netPaise: 0
    });
  }

  let kittyTotalInPaise = 0;
  for (const k of kittyContributions) {
    const entry = map.get(k.memberId);
    if (entry && k.amountPaise > 0) {
      entry.kittyContributedPaise += k.amountPaise;
      kittyTotalInPaise += k.amountPaise;
    }
  }

  let totalGroupSpendPaise = 0;
  let totalPersonalSpendPaise = 0;
  let kittySpentPaise = 0;

  for (const exp of expenses) {
    if (exp.amountPaise <= 0) continue;

    if (exp.splitMode === "personal") {
      totalPersonalSpendPaise += exp.amountPaise;
      const payer = map.get(exp.paidBy);
      if (payer) {
        payer.personalSpendPaise += exp.amountPaise;
      }
      continue;
    }

    totalGroupSpendPaise += exp.amountPaise;

    if (exp.paidBy === "kitty") {
      kittySpentPaise += exp.amountPaise;
    } else {
      const payer = map.get(exp.paidBy);
      if (payer) {
        payer.totalPaidPaise += exp.amountPaise;
        payer.netPaise += exp.amountPaise;
      }
    }

    for (const [memberId, sharePaise] of Object.entries(exp.splits ?? {})) {
      const target = map.get(memberId);
      if (target && sharePaise > 0) {
        target.fairSharePaise += sharePaise;
        target.netPaise -= sharePaise;
      }
    }
  }

  // Attribute kitty-funded spend back to kitty contributors proportionally
  // (or equally among members if kitty was used without prior contributions)
  // so sum(netPaise) === 0 holds strictly.
  if (kittySpentPaise > 0 && members.length > 0) {
    const coveredByContributions = Math.min(kittySpentPaise, kittyTotalInPaise);
    const uncoveredExcess = kittySpentPaise - coveredByContributions;

    if (coveredByContributions > 0 && kittyTotalInPaise > 0) {
      const contributorShares: Record<string, number> = {};
      for (const m of members) {
        const contrib = map.get(m.id)?.kittyContributedPaise ?? 0;
        if (contrib > 0) contributorShares[m.id] = contrib;
      }
      const funded = computeShareSplits(coveredByContributions, contributorShares);
      for (const [memberId, fundedPaise] of Object.entries(funded)) {
        const target = map.get(memberId);
        if (target) {
          target.totalPaidPaise += fundedPaise;
          target.netPaise += fundedPaise;
        }
      }
    }

    if (uncoveredExcess > 0) {
      const equalCredit = computeEqualSplits(
        uncoveredExcess,
        members.map((m) => m.id)
      );
      for (const [memberId, creditPaise] of Object.entries(equalCredit)) {
        const target = map.get(memberId);
        if (target) {
          target.totalPaidPaise += creditPaise;
          target.netPaise += creditPaise;
        }
      }
    }
  }

  // Apply recorded settlements
  for (const stl of settlements) {
    if (stl.amountPaise <= 0) continue;
    const from = map.get(stl.fromMemberId);
    const to = map.get(stl.toMemberId);
    if (from && to && from !== to) {
      from.settledPaidPaise += stl.amountPaise;
      from.netPaise += stl.amountPaise;
      to.settledReceivedPaise += stl.amountPaise;
      to.netPaise -= stl.amountPaise;
    }
  }

  return {
    balances: members.map((m) => map.get(m.id)!),
    totalGroupSpendPaise,
    totalPersonalSpendPaise,
    kittyTotalInPaise,
    kittySpentPaise,
    kittyRemainingPaise: kittyTotalInPaise - kittySpentPaise
  };
}

/**
 * Minimum Cash Flow debt simplification algorithm in integer paise.
 * Produces at most (N - 1) transfers for N members.
 */
export function simplifyDebts(balances: MemberBalance[]): SimplifiedTransfer[] {
  const creditors = balances
    .filter((b) => b.netPaise > 0)
    .map((b) => ({ id: b.member.id, amount: b.netPaise }))
    .sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : a.id.localeCompare(b.id)));

  const debtors = balances
    .filter((b) => b.netPaise < 0)
    .map((b) => ({ id: b.member.id, amount: Math.abs(b.netPaise) }))
    .sort((a, b) => (b.amount !== a.amount ? b.amount - a.amount : a.id.localeCompare(b.id)));

  const transfers: SimplifiedTransfer[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transfer = Math.min(debtor.amount, creditor.amount);

    if (transfer > 0) {
      transfers.push({
        fromMemberId: debtor.id,
        toMemberId: creditor.id,
        amountPaise: transfer
      });
    }

    debtor.amount -= transfer;
    creditor.amount -= transfer;

    if (debtor.amount === 0) i++;
    if (creditor.amount === 0) j++;
  }

  return transfers;
}

/**
 * Computes per-member trip collection:
 *   Package Base (2-sharing / 3-sharing / custom)
 *   + GST % on Package ONLY (not on tickets)
 *   + Going Ticket + Return Ticket
 * minus part-by-part lumpsum installments paid so far.
 * Also computes organizer net pool after subtracting booked tickets.
 */
export function computeTripCollections(
  members: Member[],
  packageTiers: PackageTiersConfig,
  collections: TripCollectionDoc[]
): {
  statuses: MemberCollectionStatus[];
  twoSharingCount: number;
  threeSharingCount: number;
  totalPackageBasePaise: number;
  totalGstPaise: number;
  totalPackageWithGstPaise: number;
  totalGoingTicketsPaise: number;
  totalReturnTicketsPaise: number;
  totalTicketsPaise: number;
  totalExpectedPaise: number;
  totalCollectedPaise: number;
  totalPendingPaise: number;
  netAfterTicketsPaise: number;
} {
  const paidByMember = new Map<string, number>();
  for (const c of collections) {
    if (c.amountPaise > 0) {
      paidByMember.set(c.memberId, (paidByMember.get(c.memberId) ?? 0) + c.amountPaise);
    }
  }

  const gstRate = (packageTiers.gstPercent ?? 5) / 100;
  const memberIds = members.map((m) => m.id);
  const groupGoingSplits = computeEqualSplits(packageTiers.groupGoingTicketPaise ?? 0, memberIds);
  const groupReturnSplits = computeEqualSplits(packageTiers.groupReturnTicketPaise ?? 0, memberIds);

  let twoSharingCount = 0;
  let threeSharingCount = 0;
  let totalPackageBasePaise = 0;
  let totalGstPaise = 0;
  let totalGoingTicketsPaise = 0;
  let totalReturnTicketsPaise = 0;
  let totalExpectedPaise = 0;
  let totalCollectedPaise = 0;

  const statuses: MemberCollectionStatus[] = members.map((member) => {
    const tier = member.sharingTier ?? "3-sharing";
    if (tier === "2-sharing") twoSharingCount++;
    if (tier === "3-sharing") threeSharingCount++;

    const packageBasePaise =
      tier === "2-sharing"
        ? packageTiers.twoSharingPaise
        : tier === "3-sharing"
        ? packageTiers.threeSharingPaise
        : member.customPackagePaise ?? 0;

    // 5% GST applies ONLY to package, NOT tickets (rounded to nearest rupee to match invoice)
    const gstPaise = Math.round((packageBasePaise / 100) * gstRate) * 100;
    const packageWithGstPaise = packageBasePaise + gstPaise;

    const goingTicketPaise = (groupGoingSplits[member.id] ?? 0) + (member.goingTicketPaise ?? 0);
    const returnTicketPaise = (groupReturnSplits[member.id] ?? 0) + (member.returnTicketPaise ?? 0);
    const ticketsTotalPaise = goingTicketPaise + returnTicketPaise;

    const totalDuePaise = packageWithGstPaise + ticketsTotalPaise;
    const paidPaise = paidByMember.get(member.id) ?? 0;
    const remainingPaise = totalDuePaise - paidPaise;

    totalPackageBasePaise += packageBasePaise;
    totalGstPaise += gstPaise;
    totalGoingTicketsPaise += goingTicketPaise;
    totalReturnTicketsPaise += returnTicketPaise;
    totalExpectedPaise += totalDuePaise;
    totalCollectedPaise += paidPaise;

    return {
      member,
      sharingTier: tier,
      packageBasePaise,
      gstPaise,
      packageWithGstPaise,
      goingTicketPaise,
      returnTicketPaise,
      ticketsTotalPaise,
      totalDuePaise,
      paidPaise,
      remainingPaise
    };
  });

  const totalTicketsPaise = totalGoingTicketsPaise + totalReturnTicketsPaise;

  return {
    statuses,
    twoSharingCount,
    threeSharingCount,
    totalPackageBasePaise,
    totalGstPaise,
    totalPackageWithGstPaise: totalPackageBasePaise + totalGstPaise,
    totalGoingTicketsPaise,
    totalReturnTicketsPaise,
    totalTicketsPaise,
    totalExpectedPaise,
    totalCollectedPaise,
    totalPendingPaise: totalExpectedPaise - totalCollectedPaise,
    netAfterTicketsPaise: totalCollectedPaise - totalTicketsPaise
  };
}

/**
 * Combines On-Trip MemberBalances with pending Pool (Package + GST + Tickets) dues
 * credited to the Organizer, preserving sum(netPaise) === 0 for single-pass settlement.
 */
export function computeUnifiedBalances(
  balances: MemberBalance[],
  poolStatuses: MemberCollectionStatus[],
  organizerId = "m1"
): MemberBalance[] {
  const cloned = balances.map((b) => ({ ...b }));
  const map = new Map(cloned.map((b) => [b.member.id, b]));
  const organizer = map.get(organizerId);
  if (!organizer) return cloned;

  for (const st of poolStatuses) {
    if (st.member.id === organizerId || st.remainingPaise === 0) continue;
    const memberBal = map.get(st.member.id);
    if (!memberBal) continue;
    // Positive remainingPaise = member owes Organizer; negative = Organizer owes member
    memberBal.netPaise -= st.remainingPaise;
    organizer.netPaise += st.remainingPaise;
  }

  return cloned;
}

/**
 * Allocates a unified settlement payment between Pool dues (paid to organizer)
 * and On-Trip expense settlements so Pool & Balances never double-count.
 */
export function allocateUnifiedSettlement(params: {
  fromMemberId: string;
  toMemberId: string;
  amountPaise: number;
  poolStatuses: MemberCollectionStatus[];
  organizerId?: string;
}): {
  poolCollectionPaise: number;
  tripSettlementPaise: number;
} {
  const { fromMemberId, toMemberId, amountPaise, poolStatuses, organizerId = "m1" } = params;
  if (amountPaise <= 0) {
    return { poolCollectionPaise: 0, tripSettlementPaise: 0 };
  }
  if (toMemberId === organizerId && fromMemberId !== organizerId) {
    const memberPool = poolStatuses.find((s) => s.member.id === fromMemberId);
    const pendingPool = Math.max(0, memberPool?.remainingPaise ?? 0);
    const poolCollectionPaise = Math.min(amountPaise, pendingPool);
    const tripSettlementPaise = amountPaise - poolCollectionPaise;
    return { poolCollectionPaise, tripSettlementPaise };
  }
  return { poolCollectionPaise: 0, tripSettlementPaise: amountPaise };
}
