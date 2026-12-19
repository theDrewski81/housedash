/**
 * Pure helpers for the Budget widget. No React or Prisma imports so they can be unit tested.
 *
 * Due dates are treated as calendar dates: the widget stores them at 12:00 UTC and reads
 * the date part of the ISO string, so a bill due "2026-12-20" shows as the 20th in any
 * US timezone instead of slipping to the 19th.
 */

export type ExpenseCategory = "bills" | "cards" | "ad_hoc";

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  bills: "Bill",
  cards: "Card",
  ad_hoc: "One-off",
};

/** Expense as returned by GET /api/widgets/budget/expenses (Prisma Decimals arrive as strings). */
export interface BudgetExpense {
  id: string;
  category: string;
  source: string;
  amount: string | number;
  dueDate: string;
  paidAmount: string | number;
  paidDate: string | null;
  balance: string | number;
}

/** Income as returned by GET /api/widgets/budget/income. */
export interface BudgetIncome {
  id: string;
  source: string;
  expectedPay: string | number;
  frequencyType: string;
  frequencyValue: number;
  frequencyDays: unknown;
}

export interface MonthlySummary {
  /** Estimated income for a month, based on each source's frequency. */
  incomeEstimate: number;
  /** Total of expenses due in the month. */
  dueTotal: number;
  /** Amount already paid toward expenses due in the month. */
  paidTotal: number;
  /** dueTotal - paidTotal, never negative. */
  remainingTotal: number;
  /** incomeEstimate - dueTotal. */
  leftOver: number;
  /** Unpaid expenses whose due date is before today (any month). */
  overdueCount: number;
}

export interface UpcomingBill extends BudgetExpense {
  dueDateKey: string;
  remaining: number;
  daysUntilDue: number;
  isOverdue: boolean;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKS_PER_MONTH = 52 / 12;

export function toAmount(value: string | number | null | undefined): number {
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** Rounds to cents to avoid float noise like 0.30000000000000004. */
function cents(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "YYYY-MM-DD" for a date in the viewer's local timezone. */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Calendar date key ("YYYY-MM-DD") of a stored due date. */
export function dueDateKey(dueDate: string): string {
  return dueDate.slice(0, 10);
}

/** ISO timestamp to store for a calendar date picked in an <input type="date">. */
export function dateKeyToStoredIso(dateKey: string): string {
  return `${dateKey}T12:00:00.000Z`;
}

function daysBetweenKeys(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / MS_PER_DAY);
}

export function remainingOn(expense: BudgetExpense): number {
  return Math.max(0, cents(toAmount(expense.amount) - toAmount(expense.paidAmount)));
}

export function isPaid(expense: BudgetExpense): boolean {
  return remainingOn(expense) === 0;
}

/**
 * Estimated monthly income for one source.
 * - monthly: paid frequencyValue times a month.
 * - weekly: paid every frequencyValue weeks, averaged over 52/12 weeks per month.
 */
export function monthlyIncomeEstimate(income: BudgetIncome): number {
  const pay = toAmount(income.expectedPay);
  const freq = income.frequencyValue > 0 ? income.frequencyValue : 1;
  if (income.frequencyType === "weekly") {
    return cents((pay * WEEKS_PER_MONTH) / freq);
  }
  return cents(pay * freq);
}

export function summarizeMonth(
  incomes: BudgetIncome[],
  expenses: BudgetExpense[],
  today: Date
): MonthlySummary {
  const todayKey = localDateKey(today);
  const monthPrefix = todayKey.slice(0, 7);

  const incomeEstimate = cents(incomes.reduce((s, i) => s + monthlyIncomeEstimate(i), 0));
  const thisMonth = expenses.filter((e) => dueDateKey(e.dueDate).startsWith(monthPrefix));
  const dueTotal = cents(thisMonth.reduce((s, e) => s + toAmount(e.amount), 0));
  const paidTotal = cents(
    thisMonth.reduce((s, e) => s + Math.min(toAmount(e.paidAmount), toAmount(e.amount)), 0)
  );
  const overdueCount = expenses.filter(
    (e) => !isPaid(e) && dueDateKey(e.dueDate) < todayKey
  ).length;

  return {
    incomeEstimate,
    dueTotal,
    paidTotal,
    remainingTotal: Math.max(0, cents(dueTotal - paidTotal)),
    leftOver: cents(incomeEstimate - dueTotal),
    overdueCount,
  };
}

/**
 * Unpaid expenses that are overdue or due within `withinDays` of today, soonest first.
 */
export function getUpcomingBills(
  expenses: BudgetExpense[],
  today: Date,
  withinDays = 30
): UpcomingBill[] {
  const todayKey = localDateKey(today);
  return expenses
    .filter((e) => !isPaid(e))
    .map((e) => {
      const key = dueDateKey(e.dueDate);
      const daysUntilDue = daysBetweenKeys(todayKey, key);
      return {
        ...e,
        dueDateKey: key,
        remaining: remainingOn(e),
        daysUntilDue,
        isOverdue: daysUntilDue < 0,
      };
    })
    .filter((b) => b.daysUntilDue <= withinDays)
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue || a.source.localeCompare(b.source));
}

/** PATCH body that marks an expense fully paid today. */
export function markPaidPayload(expense: BudgetExpense, today: Date) {
  return {
    paidAmount: toAmount(expense.amount),
    paidDate: dateKeyToStoredIso(localDateKey(today)),
  };
}

/** PATCH body that undoes a payment. */
export function markUnpaidPayload() {
  return { paidAmount: 0, paidDate: null };
}

export function formatDueLabel(daysUntilDue: number): string {
  if (daysUntilDue < -1) return `${-daysUntilDue} days overdue`;
  if (daysUntilDue === -1) return "1 day overdue";
  if (daysUntilDue === 0) return "Due today";
  if (daysUntilDue === 1) return "Due tomorrow";
  return `Due in ${daysUntilDue} days`;
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function formatCurrency(n: number): string {
  return currency.format(n);
}

/** "Dec 20" for a "YYYY-MM-DD" key, without timezone shifting. */
export function formatDateKey(key: string): string {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
