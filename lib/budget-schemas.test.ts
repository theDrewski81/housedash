import { describe, it, expect } from "vitest";
import { expenseCreateSchema, expenseUpdateSchema, incomeSchema } from "./budget-schemas";

describe("incomeSchema", () => {
  it("normalizes a monthly schedule", () => {
    const r = incomeSchema.parse({
      source: " Salary ",
      expectedPay: "2500.50",
      frequencyType: "monthly",
      frequencyDays: [15, 1, 15],
    });
    expect(r).toEqual({
      source: "Salary",
      expectedPay: 2500.5,
      frequencyType: "monthly",
      frequencyValue: 2,
      frequencyDays: [1, 15],
      anchorDate: null,
    });
  });

  it("stores the anchor's weekday for a biweekly schedule", () => {
    const r = incomeSchema.parse({
      source: "Salary",
      expectedPay: 2000,
      frequencyType: "weekly",
      frequencyValue: 2,
      anchorDate: "2026-01-02",
    });
    expect(r.frequencyDays).toEqual([5]); // Friday
    expect(r.anchorDate?.toISOString()).toBe("2026-01-02T00:00:00.000Z");
  });

  it("requires pay days or an anchor", () => {
    expect(incomeSchema.safeParse({ source: "A", expectedPay: 1, frequencyType: "monthly" }).success).toBe(false);
    expect(incomeSchema.safeParse({ source: "A", expectedPay: 1, frequencyType: "weekly" }).success).toBe(false);
  });

  it("rejects zero pay", () => {
    expect(
      incomeSchema.safeParse({ source: "A", expectedPay: 0, frequencyType: "monthly", frequencyDays: [1] }).success
    ).toBe(false);
  });
});

describe("expense schemas", () => {
  it("validates a new bill", () => {
    expect(expenseCreateSchema.safeParse({ source: "Power", amount: 80, dueDate: "2026-12-20" }).success).toBe(true);
    expect(expenseCreateSchema.safeParse({ source: "", amount: 80, dueDate: "2026-12-20" }).success).toBe(false);
    expect(expenseCreateSchema.safeParse({ source: "Power", amount: 80, dueDate: "soon" }).success).toBe(false);
    expect(expenseCreateSchema.safeParse({ source: "Power", amount: 80, dueDate: "2026-12-20", category: "x" }).success).toBe(false);
  });

  it("accepts a mark-paid or undo update", () => {
    expect(expenseUpdateSchema.safeParse({ paidAmount: 80, paidDate: "2026-12-19T12:00:00.000Z" }).success).toBe(true);
    expect(expenseUpdateSchema.safeParse({ paidAmount: 0, paidDate: null }).success).toBe(true);
    expect(expenseUpdateSchema.safeParse({ paidAmount: -1 }).success).toBe(false);
  });
});
