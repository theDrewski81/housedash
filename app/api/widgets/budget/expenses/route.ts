import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { adminOnlyResponse } from "@/lib/api-guards";
import { expenseCreateSchema, validationError } from "@/lib/budget-schemas";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

export async function GET(request: NextRequest) {
  try {
    const householdUserId = await getHouseholdUserId();
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");

    const where: { userId: string; category?: string } = { userId: householdUserId };
    if (category) where.category = category;

    const expenses = await prisma.budgetExpense.findMany({
      where,
      orderBy: { dueDate: "asc" },
    });

    return NextResponse.json(expenses);
  } catch (error) {
    console.error("Budget expenses GET error:", error);
    return NextResponse.json(
      { error: "Failed to fetch expenses" },
      { status: 500 }
    );
  }
}

/** Admin only: bills are managed in Admin Settings. */
async function handlePOST(request: NextRequest) {
  const denied = await adminOnlyResponse();
  if (denied) return denied;
  try {
    const householdUserId = await getHouseholdUserId();
    const parsed = expenseCreateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(validationError(parsed.error), { status: 400 });
    }
    const body = parsed.data;

    const expense = await prisma.budgetExpense.create({
      data: {
        userId: householdUserId,
        category: body.category,
        source: body.source,
        amount: body.amount,
        dueDate: new Date(body.dueDate),
        balance: body.balance ?? 0,
      },
    });

    return NextResponse.json(expense);
  } catch (error) {
    console.error("Budget expenses POST error:", error);
    return NextResponse.json(
      { error: "Failed to create expense" },
      { status: 500 }
    );
  }
}

export const POST = withLiveUpdate("budget", handlePOST);
