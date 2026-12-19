import { z } from "zod";

/** "YYYY-MM-DD" or a full ISO timestamp. */
const dateString = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), { message: "Invalid date" });

const money = z.coerce.number().finite().min(0).max(99_999_999.99);

export const expenseCreateSchema = z.object({
  category: z.enum(["bills", "cards", "ad_hoc"]).default("bills"),
  source: z.string().trim().min(1).max(100),
  amount: money.refine((n) => n > 0, { message: "Amount must be more than 0" }),
  dueDate: dateString,
  balance: money.optional(),
});

export const expenseUpdateSchema = expenseCreateSchema.partial().extend({
  paidAmount: money.optional(),
  paidDate: dateString.nullable().optional(),
});

/** Fields any signed-in user may change (marking a bill paid or unpaid). */
export const PAYMENT_FIELDS = ["paidAmount", "paidDate"] as const;

export const incomeSchema = z
  .object({
    source: z.string().trim().min(1).max(100),
    expectedPay: money.refine((n) => n > 0, { message: "Pay must be more than 0" }),
    frequencyType: z.enum(["monthly", "weekly"]),
    /** monthly: number of pay days (derived); weekly: every N weeks. */
    frequencyValue: z.coerce.number().int().min(1).max(52).optional(),
    /** monthly: days of the month 1-31 (31 = last day). Ignored for weekly. */
    frequencyDays: z.array(z.coerce.number().int().min(1).max(31)).max(31).optional(),
    /** weekly: a known payday. */
    anchorDate: dateString.nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.frequencyType === "monthly" && !(v.frequencyDays && v.frequencyDays.length > 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["frequencyDays"], message: "Pick at least one pay day" });
    }
    if (v.frequencyType === "weekly" && !v.anchorDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["anchorDate"], message: "Enter a recent payday" });
    }
  })
  .transform((v) => {
    if (v.frequencyType === "monthly") {
      const days = Array.from(new Set(v.frequencyDays ?? [])).sort((a, b) => a - b);
      return {
        source: v.source,
        expectedPay: v.expectedPay,
        frequencyType: v.frequencyType,
        frequencyValue: days.length,
        frequencyDays: days,
        anchorDate: null as Date | null,
      };
    }
    const anchor = new Date(`${(v.anchorDate as string).slice(0, 10)}T00:00:00.000Z`);
    return {
      source: v.source,
      expectedPay: v.expectedPay,
      frequencyType: v.frequencyType,
      frequencyValue: v.frequencyValue ?? 1,
      frequencyDays: [anchor.getUTCDay()],
      anchorDate: anchor as Date | null,
    };
  });

export function validationError(error: z.ZodError) {
  const first = error.issues[0];
  return {
    error: first ? `${first.path.join(".") || "body"}: ${first.message}` : "Invalid request",
  };
}
