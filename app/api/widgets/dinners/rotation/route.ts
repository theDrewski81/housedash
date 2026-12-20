import { NextRequest, NextResponse } from "next/server";
import { getHouseholdUserId } from "@/lib/auth-helpers";
import { prisma } from "@/lib/db/prisma";
import { withLiveUpdate } from "@/lib/live-updates";

function isMissingTableError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /relation "dinner_rotations" does not exist|Table.*dinner_rotations.*doesn't exist/i.test(msg);
}

function dedupeRotationByMealName<T extends { mealName: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = item.mealName.trim().toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function optionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export async function GET() {
  try {
    const householdUserId = await getHouseholdUserId();
    const items = await prisma.dinnerRotation.findMany({
      where: { userId: householdUserId },
      orderBy: { createdAt: "asc" },
    });
    const deduped = dedupeRotationByMealName(items);
    return NextResponse.json(deduped);
  } catch (error) {
    console.error("Dinner rotation API error:", error);
    if (isMissingTableError(error)) {
      return NextResponse.json(
        { error: "Rotation not available. Run database migrations." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to fetch rotation" },
      { status: 500 }
    );
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const householdUserId = await getHouseholdUserId();
    const body = await request.json();
    const mealName = typeof body.mealName === "string" ? body.mealName.trim() : "";
    if (!mealName) {
      return NextResponse.json({ error: "Meal name is required" }, { status: 400 });
    }
    const details = {
      description: optionalText(body.description),
      url: optionalText(body.url),
      ingredients: optionalText(body.ingredients),
    };

    // A meal already in the rotation (same name, any case) is updated with the
    // new details instead of being added twice, so re-saving a meal refreshes it.
    const existing = await prisma.dinnerRotation.findFirst({
      where: {
        userId: householdUserId,
        mealName: { equals: mealName, mode: "insensitive" },
      },
      orderBy: { createdAt: "asc" },
    });
    const item = existing
      ? await prisma.dinnerRotation.update({
          where: { id: existing.id },
          data: {
            ...(details.description !== null && { description: details.description }),
            ...(details.url !== null && { url: details.url }),
            ...(details.ingredients !== null && { ingredients: details.ingredients }),
          },
        })
      : await prisma.dinnerRotation.create({
          data: { userId: householdUserId, mealName, ...details },
        });
    return NextResponse.json(item);
  } catch (error) {
    console.error("Dinner rotation API error:", error);
    if (isMissingTableError(error)) {
      return NextResponse.json(
        { error: "Rotation not available. Run database migrations." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "Failed to add to rotation" },
      { status: 500 }
    );
  }
}

export const POST = withLiveUpdate("dinners", handlePOST);
