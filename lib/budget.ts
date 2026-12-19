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
  /** "YYYY-MM-DD..." of a known payday; required for weekly schedules. */
  anchorDate?: string | null;
}

export interface Payday {
  incomeId: string;
  source: string;
  dateKey: string;
  amount: number;
}

export interface MonthlySummary {
  /** Income from paydays that fall in the month. */
  incomeTotal: number;
  /** Total of expenses due in the month. */
  dueTotal: number;
  /** Amount already paid toward expenses due in the month. */
  paidTotal: number;
  /** dueTotal - paidTotal, never negative. */
  remainingTotal: number;
  /** incomeTotal - dueTotal. */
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

/** Days of the month (1-31) a monthly source pays on; 31 means "last day of the month". */
export function monthlyPayDays(income: BudgetIncome): number[] {
  const raw = Array.isArray(income.frequencyDays) ? income.frequencyDays : [income.frequencyDays];
  const days = raw
    .map((d) => Number(d))
    .filter((d) => Number.isInteger(d) && d >= 1 && d <= 31);
  return Array.from(new Set(days)).sort((a, b) => a - b);
}

/** Parses "1, 15, last" into [1, 15, 31]; returns null if any part is invalid. */
export function parsePayDays(text: string): number[] | null {
  const parts = text
    .split(/[,\s]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);
  if (parts.length === 0) return null;
  const days: number[] = [];
  for (const p of parts) {
    const n = p === "last" ? 31 : Number(p);
    if (!Number.isInteger(n) || n < 1 || n > 31) return null;
    days.push(n);
  }
  return days;
}

function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function keyFromUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Paydays for one income source in the month containing `monthKey` ("YYYY-MM" or "YYYY-MM-DD").
 * - monthly: each day in frequencyDays; a day past the month's end (e.g. 31 in February) moves to the last day.
 * - weekly: every frequencyValue weeks counting from anchorDate. Without an anchor there are no paydays.
 * Paydays are not moved for weekends or holidays.
 */
export function paydaysInMonth(income: BudgetIncome, monthKey: string): Payday[] {
  const year = Number(monthKey.slice(0, 4));
  const month1 = Number(monthKey.slice(5, 7));
  const lastDay = daysInMonth(year, month1);
  const amount = toAmount(income.expectedPay);
  const make = (dateKey: string): Payday => ({
    incomeId: income.id,
    source: income.source,
    dateKey,
    amount,
  });

  if (income.frequencyType === "weekly") {
    if (!income.anchorDate) return [];
    const stepDays = 7 * (income.frequencyValue > 0 ? income.frequencyValue : 1);
    const anchor = Date.parse(`${income.anchorDate.slice(0, 10)}T00:00:00Z`);
    const monthStart = Date.UTC(year, month1 - 1, 1);
    const monthEnd = Date.UTC(year, month1 - 1, lastDay);
    // First payday on or after the start of the month (works for anchors before or after it).
    const stepsToStart = Math.ceil((monthStart - anchor) / (stepDays * MS_PER_DAY));
    const result: Payday[] = [];
    for (let t = anchor + stepsToStart * stepDays * MS_PER_DAY; t <= monthEnd; t += stepDays * MS_PER_DAY) {
      result.push(make(keyFromUtc(new Date(t))));
    }
    return result;
  }

  const days = Array.from(new Set(monthlyPayDays(income).map((d) => Math.min(d, lastDay))));
  return days.map((d) => make(`${monthKey.slice(0, 7)}-${String(d).padStart(2, "0")}`));
}

/** Every payday in the month across all sources, in date order. */
export function allPaydaysInMonth(incomes: BudgetIncome[], monthKey: string): Payday[] {
  return incomes
    .flatMap((i) => paydaysInMonth(i, monthKey))
    .sort((a, b) => a.dateKey.localeCompare(b.dateKey) || a.source.localeCompare(b.source));
}

/** Short description of a schedule, e.g. "1st & 15th" or "Every 2 weeks from Jan 2". */
export function describeSchedule(income: BudgetIncome): string {
  if (income.frequencyType === "weekly") {
    const n = income.frequencyValue > 0 ? income.frequencyValue : 1;
    const every = n === 1 ? "Every week" : `Every ${n} weeks`;
    return income.anchorDate ? `${every} from ${formatDateKey(income.anchorDate.slice(0, 10))}` : `${every} (no start date)`;
  }
  const days = monthlyPayDays(income);
  if (days.length === 0) return "Monthly (no days set)";
  return days.map((d) => (d === 31 ? "last day" : ordinal(d))).join(" & ");
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}

export function summarizeMonth(
  incomes: BudgetIncome[],
  expenses: BudgetExpense[],
  today: Date
): MonthlySummary {
  const todayKey = localDateKey(today);
  const monthPrefix = todayKey.slice(0, 7);

  const incomeTotal = cents(allPaydaysInMonth(incomes, todayKey).reduce((s, p) => s + p.amount, 0));
  const thisMonth = expenses.filter((e) => dueDateKey(e.dueDate).startsWith(monthPrefix));
  const dueTotal = cents(thisMonth.reduce((s, e) => s + toAmount(e.amount), 0));
  const paidTotal = cents(
    thisMonth.reduce((s, e) => s + Math.min(toAmount(e.paidAmount), toAmount(e.amount)), 0)
  );
  const overdueCount = expenses.filter(
    (e) => !isPaid(e) && dueDateKey(e.dueDate) < todayKey
  ).length;

  return {
    incomeTotal,
    dueTotal,
    paidTotal,
    remainingTotal: Math.max(0, cents(dueTotal - paidTotal)),
    leftOver: cents(incomeTotal - dueTotal),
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
