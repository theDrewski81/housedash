import { describe, it, expect } from "vitest";
import {
  type BudgetExpense,
  type BudgetIncome,
  dateKeyToStoredIso,
  dueDateKey,
  formatDueLabel,
  getUpcomingBills,
  isPaid,
  markPaidPayload,
  monthlyIncomeEstimate,
  summarizeMonth,
} from "./budget";

const today = new Date(2026, 11, 19, 15, 0); // Dec 19 2026, local time

function expense(overrides: Partial<BudgetExpense>): BudgetExpense {
  return {
    id: overrides.source ?? "x",
    category: "bills",
    source: "Bill",
    amount: "100.00",
    dueDate: dateKeyToStoredIso("2026-12-20"),
    paidAmount: "0",
    paidDate: null,
    balance: "0",
    ...overrides,
  };
}

function income(overrides: Partial<BudgetIncome>): BudgetIncome {
  return {
    id: "i",
    source: "Job",
    expectedPay: "1000.00",
    frequencyType: "monthly",
    frequencyValue: 2,
    frequencyDays: [1, 15],
    ...overrides,
  };
}

describe("monthlyIncomeEstimate", () => {
  it("multiplies monthly pay by times per month", () => {
    expect(monthlyIncomeEstimate(income({}))).toBe(2000);
  });

  it("averages weekly pay over 52/12 weeks", () => {
    expect(monthlyIncomeEstimate(income({ frequencyType: "weekly", frequencyValue: 2 }))).toBe(2166.67);
  });

  it("treats a zero frequency as 1", () => {
    expect(monthlyIncomeEstimate(income({ frequencyValue: 0 }))).toBe(1000);
  });
});

describe("summarizeMonth", () => {
  it("totals only this month's expenses and counts overdue from any month", () => {
    const s = summarizeMonth(
      [income({})],
      [
        expense({ source: "Rent", amount: "1200", dueDate: dateKeyToStoredIso("2026-12-01"), paidAmount: "1200" }),
        expense({ source: "Power", amount: "80.10", dueDate: dateKeyToStoredIso("2026-12-10") }),
        expense({ source: "Water", amount: "40.20", dueDate: dateKeyToStoredIso("2026-12-28"), paidAmount: "10" }),
        expense({ source: "Old", amount: "50", dueDate: dateKeyToStoredIso("2026-11-15") }),
        expense({ source: "Next", amount: "999", dueDate: dateKeyToStoredIso("2027-01-02") }),
      ],
      today
    );
    expect(s).toEqual({
      incomeEstimate: 2000,
      dueTotal: 1320.3,
      paidTotal: 1210,
      remainingTotal: 110.3,
      leftOver: 679.7,
      overdueCount: 2,
    });
  });

  it("caps overpayment at the amount due", () => {
    const s = summarizeMonth([], [expense({ amount: "50", paidAmount: "75" })], today);
    expect(s.paidTotal).toBe(50);
    expect(s.remainingTotal).toBe(0);
  });
});

describe("getUpcomingBills", () => {
  it("returns unpaid bills within the window, overdue first", () => {
    const bills = getUpcomingBills(
      [
        expense({ source: "Paid", paidAmount: "100" }),
        expense({ source: "Tomorrow", dueDate: dateKeyToStoredIso("2026-12-20") }),
        expense({ source: "Late", dueDate: dateKeyToStoredIso("2026-12-15") }),
        expense({ source: "Far", dueDate: dateKeyToStoredIso("2027-03-01") }),
        expense({ source: "Partial", dueDate: dateKeyToStoredIso("2026-12-19"), paidAmount: "60" }),
      ],
      today
    );
    expect(bills.map((b) => [b.source, b.daysUntilDue, b.isOverdue, b.remaining])).toEqual([
      ["Late", -4, true, 100],
      ["Partial", 0, false, 40],
      ["Tomorrow", 1, false, 100],
    ]);
  });
});

describe("dates and payments", () => {
  it("round-trips a calendar date without timezone shift", () => {
    expect(dueDateKey(dateKeyToStoredIso("2026-12-20"))).toBe("2026-12-20");
  });

  it("builds a mark-paid payload for the full amount dated today", () => {
    const e = expense({ amount: "42.50" });
    const payload = markPaidPayload(e, today);
    expect(payload).toEqual({ paidAmount: 42.5, paidDate: "2026-12-19T12:00:00.000Z" });
    expect(isPaid({ ...e, paidAmount: payload.paidAmount })).toBe(true);
  });

  it("labels due dates", () => {
    expect(formatDueLabel(-3)).toBe("3 days overdue");
    expect(formatDueLabel(-1)).toBe("1 day overdue");
    expect(formatDueLabel(0)).toBe("Due today");
    expect(formatDueLabel(1)).toBe("Due tomorrow");
    expect(formatDueLabel(5)).toBe("Due in 5 days");
  });
});
