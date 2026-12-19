import { describe, it, expect } from "vitest";
import {
  type BudgetExpense,
  type BudgetIncome,
  dateKeyToStoredIso,
  dueDateKey,
  formatDueLabel,
  getUpcomingBills,
  isPaid,
  describeSchedule,
  markPaidPayload,
  parsePayDays,
  paydaysInMonth,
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

describe("paydaysInMonth", () => {
  const keys = (i: BudgetIncome, month: string) => paydaysInMonth(i, month).map((p) => p.dateKey);

  it("pays monthly sources on their days", () => {
    expect(keys(income({}), "2026-12")).toEqual(["2026-12-01", "2026-12-15"]);
  });

  it("moves day 31 (or 30) to the last day of a short month", () => {
    const i = income({ frequencyDays: [15, 31], frequencyValue: 2 });
    expect(keys(i, "2027-02")).toEqual(["2027-02-15", "2027-02-28"]);
    expect(keys(income({ frequencyDays: [30, 31] }), "2027-02")).toEqual(["2027-02-28"]);
  });

  it("counts biweekly paydays from an anchor before the month", () => {
    const i = income({ frequencyType: "weekly", frequencyValue: 2, frequencyDays: [5], anchorDate: "2026-01-02" });
    // Fridays every 2 weeks from Jan 2 2026: ... Dec 4, Dec 18; Jan 1 2027, Jan 15, Jan 29 (a 3-paycheck month)
    expect(keys(i, "2026-12")).toEqual(["2026-12-04", "2026-12-18"]);
    expect(keys(i, "2027-01")).toEqual(["2027-01-01", "2027-01-15", "2027-01-29"]);
  });

  it("counts from an anchor after the month too", () => {
    const i = income({ frequencyType: "weekly", frequencyValue: 2, anchorDate: "2027-06-04T00:00:00.000Z" });
    expect(keys(i, "2026-12")).toEqual(["2026-12-04", "2026-12-18"]);
  });

  it("has no paydays for a weekly source without an anchor", () => {
    expect(keys(income({ frequencyType: "weekly", anchorDate: null }), "2026-12")).toEqual([]);
  });

  it("describes schedules", () => {
    expect(describeSchedule(income({ frequencyDays: [1, 15] }))).toBe("1st & 15th");
    expect(describeSchedule(income({ frequencyDays: [22, 31] }))).toBe("22nd & last day");
    expect(
      describeSchedule(income({ frequencyType: "weekly", frequencyValue: 2, anchorDate: "2026-01-02" }))
    ).toBe("Every 2 weeks from Jan 2");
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
      incomeTotal: 2000,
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

describe("parsePayDays", () => {
  it("parses days and 'last'", () => {
    expect(parsePayDays("1, 15")).toEqual([1, 15]);
    expect(parsePayDays("15 last")).toEqual([15, 31]);
  });

  it("rejects empty or out-of-range input", () => {
    expect(parsePayDays("")).toBeNull();
    expect(parsePayDays("0, 15")).toBeNull();
    expect(parsePayDays("32")).toBeNull();
    expect(parsePayDays("first")).toBeNull();
  });
});
