import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { parseCalendarDate } from "@/lib/date-utils";
import { withLiveUpdate } from "@/lib/live-updates";

async function handlePATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();
    const body = await request.json();

    const dinner = await prisma.dinner.update({
      where: {
        id,
        userId: householdUserId,
      },
      data: {
        ...(body.mealName && { mealName: body.mealName }),
        ...(body.description !== undefined && { description: body.description }),
        ...(body.url !== undefined && { url: body.url || null }),
        ...(body.ingredients !== undefined && {
          ingredients: body.ingredients || null,
        }),
        ...(body.isComplete !== undefined && { isComplete: body.isComplete }),
        ...(body.orderIndex !== undefined && { orderIndex: body.orderIndex }),
        ...(body.date && { date: parseCalendarDate(body.date) }),
        ...(body.linkedDinnerId !== undefined && {
          linkedDinnerId: body.linkedDinnerId,
        }),
      },
    });

    return NextResponse.json(dinner);
  } catch (error) {
    console.error("Dinners API error:", error);
    return NextResponse.json(
      { error: "Failed to update dinner" },
      { status: 500 }
    );
  }
}

async function handleDELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();

    await prisma.dinner.delete({
      where: {
        id,
        userId: householdUserId,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Dinners API error:", error);
    return NextResponse.json(
      { error: "Failed to delete dinner" },
      { status: 500 }
    );
  }
}

export const PATCH = withLiveUpdate("dinners", handlePATCH);
export const DELETE = withLiveUpdate("dinners", handleDELETE);
