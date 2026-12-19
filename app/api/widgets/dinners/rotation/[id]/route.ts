import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

async function handleDELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const householdUserId = await getHouseholdUserId();
    await prisma.dinnerRotation.delete({
      where: {
        id,
        userId: householdUserId,
      },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Dinner rotation API error:", error);
    return NextResponse.json(
      { error: "Failed to remove from rotation" },
      { status: 500 }
    );
  }
}

export const DELETE = withLiveUpdate("dinners", handleDELETE);
