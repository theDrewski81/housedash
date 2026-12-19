import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { adminOnlyResponse } from "@/lib/api-guards";
import { PAYMENT_FIELDS, expenseUpdateSchema, validationError } from "@/lib/budget-schemas";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

/**
 * Any signed-in user may change payment fields (mark paid / undo).
 * Changing anything else is admin only.
 */
async function handlePATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const raw = await request.json();
    const parsed = expenseUpdateSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(validationError(parsed.error), { status: 400 });
    }
    const body = parsed.data;

    const paymentOnly = Object.keys(raw ?? {}).every((k) =>
      (PAYMENT_FIELDS as readonly string[]).includes(k)
    );
    if (!paymentOnly) {
      const denied = await adminOnlyResponse();
      if (denied) return denied;
    }

    const householdUserId = await getHouseholdUserId();
    const expense = await prisma.budgetExpense.update({
      where: {
        id,
        userId: householdUserId,
      },
      data: {
        ...(body.category !== undefined && { category: body.category }),
        ...(body.source !== undefined && { source: body.source }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...(body.dueDate !== undefined && { dueDate: new Date(body.dueDate) }),
        ...(body.paidAmount !== undefined && { paidAmount: body.paidAmount }),
        ...(body.paidDate !== undefined && {
          paidDate: body.paidDate ? new Date(body.paidDate) : null,
        }),
        ...(body.balance !== undefined && { balance: body.balance }),
      },
    });

    return NextResponse.json(expense);
  } catch (error) {
    console.error("Budget expense PATCH error:", error);
    return NextResponse.json(
      { error: "Failed to update expense" },
      { status: 500 }
    );
  }
}

/** Admin only. */
async function handleDELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await adminOnlyResponse();
  if (denied) return denied;
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();

    await prisma.budgetExpense.delete({
      where: {
        id,
        userId: householdUserId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Budget expense DELETE error:", error);
    return NextResponse.json(
      { error: "Failed to delete expense" },
      { status: 500 }
    );
  }
}

export const PATCH = withLiveUpdate("budget", handlePATCH);
export const DELETE = withLiveUpdate("budget", handleDELETE);
