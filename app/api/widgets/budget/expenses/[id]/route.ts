import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

async function handlePATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();
    const body = await request.json();

    const expense = await prisma.budgetExpense.update({
      where: {
        id,
        userId: householdUserId,
      },
      data: {
        ...(body.category && { category: body.category }),
        ...(body.source && { source: body.source }),
        ...(body.amount !== undefined && { amount: body.amount }),
        ...(body.dueDate && { dueDate: new Date(body.dueDate) }),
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

async function handleDELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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
