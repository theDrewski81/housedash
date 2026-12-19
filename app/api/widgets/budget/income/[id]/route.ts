import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { adminOnlyResponse } from "@/lib/api-guards";
import { incomeSchema, validationError } from "@/lib/budget-schemas";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

/** Admin only. Expects the full income object (same shape as POST). */
async function handlePATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await adminOnlyResponse();
  if (denied) return denied;
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();
    const parsed = incomeSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(validationError(parsed.error), { status: 400 });
    }

    const income = await prisma.budgetIncome.update({
      where: {
        id,
        userId: householdUserId,
      },
      data: parsed.data,
    });

    return NextResponse.json(income);
  } catch (error) {
    console.error("Budget Income API error:", error);
    return NextResponse.json(
      { error: "Failed to update income" },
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

    await prisma.budgetIncome.delete({
      where: {
        id,
        userId: householdUserId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Budget Income API error:", error);
    return NextResponse.json(
      { error: "Failed to delete income" },
      { status: 500 }
    );
  }
}

export const PATCH = withLiveUpdate("budget", handlePATCH);
export const DELETE = withLiveUpdate("budget", handleDELETE);
