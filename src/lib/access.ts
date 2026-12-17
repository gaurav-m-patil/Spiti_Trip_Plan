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
 * Only the individual who owns/logged an expense can edit or delete it
 * (and non-admins must also be on/after EXPENSE_UNLOCK_DATE).
 */
export function canModifyExpense(
  expense: Pick<ExpenseDoc, "loggedBy" | "paidBy" | "splitMode">,
  member: Member,
  currentDateStr: string = getLocalDateStr()
): boolean {
  if (!canMemberLogExpenses(member, currentDateStr)) return false;
  if (expense.loggedBy) {
    return expense.loggedBy === member.id;
  }
  return expense.paidBy === member.id;
}
