import { describe, expect, it } from "vitest";
import { canMemberLogExpenses, canModifyExpense, canModifySettlement, isAdminMember } from "../access";
import { decodeAdminPin, DEMO_PIN, DEMO_PIN_HASH, encodeAdminPin, hashPin, verifyPin } from "../pin";
import {
  allocateUnifiedSettlement,
  computeEqualSplits,
  computeMemberBalances,
  computeShareSplits,
  computeTripCollections,
  computeUnifiedBalances,
  simplifyDebts
} from "../settlement";
import { toPaise } from "../currency";
import type { ExpenseDoc, KittyContributionDoc, Member, PackageTiersConfig, SettlementDoc, TripCollectionDoc } from "../../types/trip";

const MEMBERS: Member[] = [
  { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee" },
  { id: "m2", name: "Aarav", initials: "AR", color: "#10b981" },
  { id: "m3", name: "Rohan", initials: "RK", color: "#f59e0b" },
  { id: "m4", name: "Vikram", initials: "VS", color: "#a78bfa" }
];

function makeExpense(partial: Partial<ExpenseDoc> & Pick<ExpenseDoc, "id" | "amountPaise" | "paidBy" | "splits">): ExpenseDoc {
  return {
    docType: "expense",
    title: "Test Expense",
    loggedBy: partial.paidBy,
    splitMode: "equal",
    category: "Food & Cafes",
    paymentMode: "Cash",
    location: "Kaza",
    date: "2026-12-20",
    timestamp: "2026-12-20T12:00:00Z",
    createdAt: "2026-12-20T12:00:00Z",
    updatedAt: "2026-12-20T12:00:00Z",
    ...partial
  };
}

describe("Integer-paise split math", () => {
  it("handles ₹100 ÷ 3 with deterministic remainder conservation", () => {
    const splits = computeEqualSplits(toPaise(100), ["m1", "m2", "m3"]);
    expect(splits).toEqual({ m1: 3334, m2: 3333, m3: 3333 });
    expect(Object.values(splits).reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it("handles ₹1,000 ÷ 3 with zero floating-point drift", () => {
    const splits = computeEqualSplits(toPaise(1000), ["m1", "m2", "m3"]);
    expect(splits).toEqual({ m1: 33334, m2: 33333, m3: 33333 });
    expect(Object.values(splits).reduce((a, b) => a + b, 0)).toBe(100000);
  });

  it("handles proportional share splits (2x, 1x, 1x) with odd remainders", () => {
    const splits = computeShareSplits(10001, { m1: 2, m2: 1, m3: 1 });
    const sum = Object.values(splits).reduce((a, b) => a + b, 0);
    expect(sum).toBe(10001);
    expect(splits.m1).toBe(5001);
    expect(splits.m2).toBe(2500);
    expect(splits.m3).toBe(2500);
  });
});

describe("Group balances, personal expenses & debt simplification", () => {
  it("excludes personal expenses from group split balances while tracking personalSpendPaise", () => {
    const expenses: ExpenseDoc[] = [
      makeExpense({
        id: "exp_1",
        amountPaise: toPaise(400),
        paidBy: "m1",
        splitMode: "equal",
        splits: computeEqualSplits(toPaise(400), ["m1", "m2", "m3", "m4"])
      }),
      makeExpense({
        id: "exp_2",
        amountPaise: toPaise(1500),
        paidBy: "m2",
        splitMode: "personal",
        splits: { m2: toPaise(1500) }
      })
    ];

    const { balances, totalGroupSpendPaise, totalPersonalSpendPaise } = computeMemberBalances(MEMBERS, expenses, []);
    expect(totalGroupSpendPaise).toBe(toPaise(400));
    expect(totalPersonalSpendPaise).toBe(toPaise(1500));

    const m1 = balances.find((b) => b.member.id === "m1")!;
    const m2 = balances.find((b) => b.member.id === "m2")!;
    expect(m1.netPaise).toBe(toPaise(300));
    expect(m2.netPaise).toBe(-toPaise(100));
    expect(m2.personalSpendPaise).toBe(toPaise(1500));
    expect(balances.reduce((s, b) => s + b.netPaise, 0)).toBe(0);
  });

  it("simplifies multi-payer subset & unequal splits into minimum transfers with sum(net) === 0", () => {
    const expenses: ExpenseDoc[] = [
      // m1 pays ₹1,200 for all 4 (₹300 each)
      makeExpense({
        id: "exp_1",
        amountPaise: toPaise(1200),
        paidBy: "m1",
        splits: computeEqualSplits(toPaise(1200), ["m1", "m2", "m3", "m4"])
      }),
      // m2 pays ₹900 for 3 of 4 (m2, m3, m4 -> ₹300 each)
      makeExpense({
        id: "exp_2",
        amountPaise: toPaise(900),
        paidBy: "m2",
        splits: computeEqualSplits(toPaise(900), ["m2", "m3", "m4"])
      }),
      // m3 pays ₹500 unequal (m1: 100, m4: 400)
      makeExpense({
        id: "exp_3",
        amountPaise: toPaise(500),
        paidBy: "m3",
        splitMode: "exact",
        splits: { m1: toPaise(100), m4: toPaise(400) }
      })
    ];

    const { balances } = computeMemberBalances(MEMBERS, expenses, []);
    expect(balances.reduce((s, b) => s + b.netPaise, 0)).toBe(0);

    // Nets: m1 = +1200 - 300 - 100 = +800; m2 = +900 - 300 - 300 = +300
    // m3 = +500 - 300 - 300 = -100; m4 = 0 - 300 - 300 - 400 = -1000
    const transfers = simplifyDebts(balances);
    expect(transfers.length).toBeLessThanOrEqual(3);
    expect(transfers).toEqual([
      { fromMemberId: "m4", toMemberId: "m1", amountPaise: toPaise(800) },
      { fromMemberId: "m4", toMemberId: "m2", amountPaise: toPaise(200) },
      { fromMemberId: "m3", toMemberId: "m2", amountPaise: toPaise(100) }
    ]);
  });

  it("handles partial and full settlements + edit/delete rollback integrity", () => {
    const expenses: ExpenseDoc[] = [
      makeExpense({
        id: "exp_1",
        amountPaise: toPaise(1000),
        paidBy: "m1",
        splits: computeEqualSplits(toPaise(1000), ["m1", "m2"])
      })
    ];

    const partialSettlement: SettlementDoc[] = [
      {
        id: "stl_1",
        docType: "settlement",
        fromMemberId: "m2",
        toMemberId: "m1",
        amountPaise: toPaise(200),
        paymentMode: "UPI",
        date: "2026-12-20",
        createdAt: "2026-12-20T14:00:00Z",
        updatedAt: "2026-12-20T14:00:00Z"
      }
    ];

    const afterPartial = computeMemberBalances(MEMBERS, expenses, partialSettlement);
    expect(simplifyDebts(afterPartial.balances)).toEqual([
      { fromMemberId: "m2", toMemberId: "m1", amountPaise: toPaise(300) }
    ]);

    const fullSettlement: SettlementDoc[] = [
      ...partialSettlement,
      {
        id: "stl_2",
        docType: "settlement",
        fromMemberId: "m2",
        toMemberId: "m1",
        amountPaise: toPaise(300),
        paymentMode: "Cash",
        date: "2026-12-20",
        createdAt: "2026-12-20T15:00:00Z",
        updatedAt: "2026-12-20T15:00:00Z"
      }
    ];

    const afterFull = computeMemberBalances(MEMBERS, expenses, fullSettlement);
    expect(simplifyDebts(afterFull.balances)).toEqual([]);

    // Rollback (delete exp_1 and settlements) restores exact zero state
    const afterDelete = computeMemberBalances(MEMBERS, [], []);
    expect(afterDelete.balances.every((b) => b.netPaise === 0)).toBe(true);
  });

  it("tracks Common Cash Pool (Kitty) contributions and remaining cash accurately", () => {
    const kitty: KittyContributionDoc[] = [
      {
        id: "kit_1",
        docType: "kitty",
        memberId: "m1",
        amountPaise: toPaise(5000),
        date: "2026-12-20",
        createdAt: "2026-12-20T10:00:00Z",
        updatedAt: "2026-12-20T10:00:00Z"
      },
      {
        id: "kit_2",
        docType: "kitty",
        memberId: "m2",
        amountPaise: toPaise(5000),
        date: "2026-12-20",
        createdAt: "2026-12-20T10:00:00Z",
        updatedAt: "2026-12-20T10:00:00Z"
      }
    ];
    const expenses: ExpenseDoc[] = [
      makeExpense({
        id: "exp_1",
        amountPaise: toPaise(4000),
        paidBy: "kitty",
        splits: computeEqualSplits(toPaise(4000), ["m1", "m2", "m3", "m4"])
      })
    ];

    const res = computeMemberBalances(MEMBERS, expenses, [], kitty);
    expect(res.kittyTotalInPaise).toBe(toPaise(10000));
    expect(res.kittySpentPaise).toBe(toPaise(4000));
    expect(res.kittyRemainingPaise).toBe(toPaise(6000));
    expect(res.balances.reduce((s, b) => s + b.netPaise, 0)).toBe(0);
    // m1 & m2 funded ₹2,000 each of the ₹4,000 spend, fair share ₹1,000 each -> +₹1,000 net
    expect(res.balances[0].netPaise).toBe(toPaise(1000));
    expect(res.balances[2].netPaise).toBe(-toPaise(1000));
  });

  it("supports 5+ dynamic members with odd-paisa split and <= 4 simplified transfers", () => {
    const fiveMembers: Member[] = [
      ...MEMBERS,
      { id: "m5", name: "Kabir", initials: "KB", color: "#fb7185" }
    ];
    const expenses: ExpenseDoc[] = [
      makeExpense({
        id: "exp_5m",
        amountPaise: toPaise(1001),
        paidBy: "m1",
        splits: computeEqualSplits(toPaise(1001), ["m1", "m2", "m3", "m4", "m5"])
      })
    ];
    const { balances } = computeMemberBalances(fiveMembers, expenses, []);
    expect(balances.reduce((s, b) => s + b.netPaise, 0)).toBe(0);
    const transfers = simplifyDebts(balances);
    expect(transfers.length).toBe(4);
    expect(transfers.reduce((s, t) => s + t.amountPaise, 0)).toBe(
      balances.filter((b) => b.netPaise > 0).reduce((s, b) => s + b.netPaise, 0)
    );
  });

  it("computes 2-sharing, 3-sharing, 5% package-only GST, common going/return tickets split ÷ 5, and lumpsum subtraction", () => {
    const fiveMembers: Member[] = [
      { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", sharingTier: "2-sharing" },
      { id: "m2", name: "Aarav", initials: "AR", color: "#10b981", sharingTier: "2-sharing" },
      { id: "m3", name: "Rohan", initials: "RK", color: "#f59e0b", sharingTier: "3-sharing" },
      { id: "m4", name: "Vikram", initials: "VS", color: "#a78bfa", sharingTier: "3-sharing" },
      { id: "m5", name: "Kabir", initials: "KB", color: "#fb7185", sharingTier: "3-sharing" }
    ];
    const tiers: PackageTiersConfig = {
      twoSharingPaise: toPaise(27999),
      threeSharingPaise: toPaise(25999),
      gstPercent: 5,
      groupGoingTicketPaise: toPaise(7850),
      groupReturnTicketPaise: 0
    };
    const collections: TripCollectionDoc[] = [
      { id: "col_1", docType: "collection", memberId: "m1", amountPaise: toPaise(20000), paymentMode: "UPI", note: "Lumpsum 1", date: "2026-12-10", createdAt: "2026-12-10T10:00:00Z", updatedAt: "2026-12-10T10:00:00Z" },
      { id: "col_2", docType: "collection", memberId: "m3", amountPaise: toPaise(15000), paymentMode: "Cash", note: "Lumpsum 1", date: "2026-12-15", createdAt: "2026-12-15T10:00:00Z", updatedAt: "2026-12-15T10:00:00Z" }
    ];

    const res = computeTripCollections(fiveMembers, tiers, collections);
    // Exact screenshot math: 2*27999 + 3*25999 = 133995; 5% GST = 6700; Package Total = 140695
    expect(res.totalPackageBasePaise).toBe(toPaise(133995));
    expect(res.totalGstPaise).toBe(toPaise(6700));
    expect(res.totalPackageWithGstPaise).toBe(toPaise(140695));

    // Common Going Ticket ₹7,850 ÷ 5 = ₹1,570 each; Return = ₹0 (not booked yet)
    expect(res.totalGoingTicketsPaise).toBe(toPaise(7850));
    expect(res.totalReturnTicketsPaise).toBe(0);
    expect(res.statuses[0].goingTicketPaise).toBe(toPaise(1570));
    expect(res.statuses[4].goingTicketPaise).toBe(toPaise(1570));

    // m1: 27999 + 1400 GST + 1570 going = 30969 due, 20000 paid -> 10969 remaining
    expect(res.statuses[0].totalDuePaise).toBe(toPaise(30969));
    expect(res.statuses[0].remainingPaise).toBe(toPaise(10969));

    // Lumpsum collected (35000) - Tickets (7850) = 27150 left for package
    expect(res.totalCollectedPaise).toBe(toPaise(35000));
    expect(res.netAfterTicketsPaise).toBe(toPaise(27150));

    // Later, Return Ticket ₹8,003 is booked & entered -> split ÷ 5 with odd-paisa conservation
    const withReturn = computeTripCollections(
      fiveMembers,
      { ...tiers, groupReturnTicketPaise: toPaise(8003) },
      collections
    );
    expect(withReturn.totalReturnTicketsPaise).toBe(toPaise(8003));
    expect(withReturn.totalTicketsPaise).toBe(toPaise(7850 + 8003));
  });

  it("verifies demo PIN 1234 and rejects wrong PINs after personal PIN change", async () => {
    expect(await verifyPin(DEMO_PIN, DEMO_PIN_HASH)).toBe(true);
    expect(await verifyPin("0000", DEMO_PIN_HASH)).toBe(false);
    const personalHash = await hashPin("4829");
    expect(await verifyPin("4829", personalHash)).toBe(true);
    expect(await verifyPin(DEMO_PIN, personalHash)).toBe(false);
    const enc = encodeAdminPin("4829");
    expect(enc).not.toBe("4829");
    expect(decodeAdminPin(enc)).toBe("4829");
  });

  it("enforces admin-only expense logging before 2027-02-05 and unlocks for all on 2027-02-05", () => {
    const admin: Member = { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", role: "organizer" };
    const member: Member = { id: "m2", name: "Anjali", initials: "AV", color: "#fb7185", role: "member" };

    expect(isAdminMember(admin)).toBe(true);
    expect(isAdminMember(member)).toBe(false);

    // Before 5 Feb 2027: only Gaurav can log
    expect(canMemberLogExpenses(admin, "2027-02-04")).toBe(true);
    expect(canMemberLogExpenses(member, "2027-02-04")).toBe(false);

    // On & after 5 Feb 2027: everyone can log
    expect(canMemberLogExpenses(member, "2027-02-05")).toBe(true);
    expect(canMemberLogExpenses(member, "2027-02-06")).toBe(true);
  });

  it("allows Admin (Gaurav) full access and restricts non-admins to their own expenses from 5 Feb 2027", () => {
    const gaurav: Member = { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", role: "organizer" };
    const anjali: Member = { id: "m2", name: "Anjali", initials: "AV", color: "#fb7185", role: "member" };
    const minal: Member = { id: "m3", name: "Minal", initials: "MV", color: "#f59e0b", role: "member" };

    const anjaliExpense = makeExpense({
      id: "exp_anjali",
      amountPaise: toPaise(600),
      paidBy: "m2",
      loggedBy: "m2",
      splitMode: "personal",
      splits: { m2: toPaise(600) }
    });

    // Before 5 Feb 2027: Gaurav (Admin) has full access; Anjali cannot edit yet
    expect(canModifyExpense(anjaliExpense, gaurav, "2027-02-04")).toBe(true);
    expect(canModifyExpense(anjaliExpense, anjali, "2027-02-04")).toBe(false);

    // On/after 5 Feb 2027: Gaurav (Admin) & Anjali (owner) can edit/delete; Minal cannot
    expect(canModifyExpense(anjaliExpense, gaurav, "2027-02-06")).toBe(true);
    expect(canModifyExpense(anjaliExpense, anjali, "2027-02-06")).toBe(true);
    expect(canModifyExpense(anjaliExpense, minal, "2027-02-06")).toBe(false);
  });

  it("unifies Pool pending dues with On-Trip balances while conserving sum(net) === 0", () => {
    const members: Member[] = [
      { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", role: "organizer", sharingTier: "2-sharing" },
      { id: "m2", name: "Anjali", initials: "AV", color: "#fb7185", role: "member", sharingTier: "3-sharing" }
    ];
    // On-trip: Anjali paid ₹1,000 split equally -> Gaurav owes Anjali ₹500
    const expenses: ExpenseDoc[] = [
      makeExpense({
        id: "exp_u1",
        amountPaise: toPaise(1000),
        paidBy: "m2",
        splits: computeEqualSplits(toPaise(1000), ["m1", "m2"])
      })
    ];
    const { balances } = computeMemberBalances(members, expenses, []);

    // Pool: Anjali's package+GST = 20000 + 1000 = 21000, paid 18000 -> owes Gaurav ₹3,000
    const pool = computeTripCollections(
      members,
      { twoSharingPaise: toPaise(20000), threeSharingPaise: toPaise(20000), gstPercent: 5 },
      [
        {
          id: "col_u1",
          docType: "collection",
          memberId: "m2",
          amountPaise: toPaise(18000),
          paymentMode: "UPI",
          date: "2026-12-16",
          createdAt: "2026-12-16T10:00:00Z",
          updatedAt: "2026-12-16T10:00:00Z"
        }
      ]
    );

    const unified = computeUnifiedBalances(balances, pool.statuses, "m1");
    expect(unified.reduce((s, b) => s + b.netPaise, 0)).toBe(0);
    // Anjali owed Gaurav ₹3,000 from Pool, minus ₹500 Gaurav owed Anjali = Anjali pays Gaurav ₹2,500
    const transfers = simplifyDebts(unified);
    expect(transfers).toEqual([
      { fromMemberId: "m2", toMemberId: "m1", amountPaise: toPaise(2500) }
    ]);
  });

  it("allocates unified settlements between Pool dues and On-Trip balances without double-counting", () => {
    const members: Member[] = [
      { id: "m1", name: "Gaurav", initials: "GP", color: "#22d3ee", sharingTier: "3-sharing" },
      { id: "m2", name: "Anjali", initials: "AV", color: "#10b981", sharingTier: "3-sharing" }
    ];
    const pool = computeTripCollections(
      members,
      { twoSharingPaise: toPaise(20000), threeSharingPaise: toPaise(20000), gstPercent: 5 },
      [
        {
          id: "col_u2",
          docType: "collection",
          memberId: "m2",
          amountPaise: toPaise(18000),
          paymentMode: "UPI",
          date: "2026-12-16",
          createdAt: "2026-12-16T10:00:00Z",
          updatedAt: "2026-12-16T10:00:00Z"
        }
      ]
    );
    // Anjali owes ₹3,000 in Pool; settles ₹3,500 to Gaurav -> ₹3,000 goes to Pool, ₹500 to On-Trip
    expect(
      allocateUnifiedSettlement({
        fromMemberId: "m2",
        toMemberId: "m1",
        amountPaise: toPaise(3500),
        poolStatuses: pool.statuses,
        organizerId: "m1"
      })
    ).toEqual({
      poolCollectionPaise: toPaise(3000),
      tripSettlementPaise: toPaise(500)
    });

    // Paying another member (not organizer) goes 100% to On-Trip settlement
    expect(
      allocateUnifiedSettlement({
        fromMemberId: "m1",
        toMemberId: "m2",
        amountPaise: toPaise(1000),
        poolStatuses: pool.statuses,
        organizerId: "m1"
      })
    ).toEqual({
      poolCollectionPaise: 0,
      tripSettlementPaise: toPaise(1000)
    });
  });

  it("enforces settlement ownership: admin can delete any, member only their own after unlock", () => {
    const admin = { ...MEMBERS[0], role: "organizer" as const };
    const member2 = { ...MEMBERS[1], role: "member" as const };
    const stl = { loggedBy: "m2", fromMemberId: "m2" };
    const otherStl = { loggedBy: "m3", fromMemberId: "m3" };

    expect(canModifySettlement(otherStl, admin, "2027-01-01")).toBe(true);
    expect(canModifySettlement(stl, member2, "2027-01-01")).toBe(false);
    expect(canModifySettlement(stl, member2, "2027-02-05")).toBe(true);
    expect(canModifySettlement(otherStl, member2, "2027-02-05")).toBe(false);
  });
});
