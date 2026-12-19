import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { adminOnlyResponse } from "@/lib/api-guards";
import { incomeSchema, validationError } from "@/lib/budget-schemas";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

export async function GET() {
  try {
    const householdUserId = await getHouseholdUserId();

    const incomes = await prisma.budgetIncome.findMany({
      where: { userId: householdUserId },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(incomes);
  } catch (error) {
    console.error("Budget Income API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch income" },
      { status: 500 }
    );
  }
}

/** Admin only: income is managed in Admin Settings. */
async function handlePOST(request: NextRequest) {
  const denied = await adminOnlyResponse();
  if (denied) return denied;
  try {
    const householdUserId = await getHouseholdUserId();
    const parsed = incomeSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(validationError(parsed.error), { status: 400 });
    }

    const income = await prisma.budgetIncome.create({
      data: { userId: householdUserId, ...parsed.data },
    });

    return NextResponse.json(income);
  } catch (error) {
    console.error("Budget Income API error:", error);
    return NextResponse.json(
      { error: "Failed to create income" },
      { status: 500 }
    );
  }
}

export const POST = withLiveUpdate("budget", handlePOST);
