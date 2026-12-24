import type { ExpenseDoc, Member } from "../types/trip";

export const EXPENSE_UNLOCK_DATE = "2027-02-05";

export function getLocalDateStr(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isAdminMember(member: Member): boolean {
  return member.role === "organizer" || member.id === "m1";
}

export function canMemberLogExpenses(
  member: Member,
  currentDateStr: string = getLocalDateStr()
): boolean {
  if (isAdminMember(member)) return true;
  return currentDateStr >= EXPENSE_UNLOCK_DATE;
}

/**
 * Admin (Gaurav) has full access to edit/delete any expense.
 * Other travelers can only edit/delete their own expenses (from EXPENSE_UNLOCK_DATE onward).
 */
export function canModifyExpense(
  expense: Pick<ExpenseDoc, "loggedBy" | "paidBy" | "splitMode">,
  member: Member,
  currentDateStr: string = getLocalDateStr()
): boolean {
  if (isAdminMember(member)) return true;
  if (!canMemberLogExpenses(member, currentDateStr)) return false;
  if (expense.loggedBy) {
    return expense.loggedBy === member.id;
  }
  return expense.paidBy === member.id;
}

export function canModifySettlement(
  settlement: Pick<import("../types/trip").SettlementDoc, "loggedBy" | "fromMemberId">,
  member: Member,
  currentDateStr: string = getLocalDateStr()
): boolean {
  if (isAdminMember(member)) return true;
  if (!canMemberLogExpenses(member, currentDateStr)) return false;
  if (settlement.loggedBy) {
    return settlement.loggedBy === member.id;
  }
  return settlement.fromMemberId === member.id;
}
