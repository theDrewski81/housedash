import { NextResponse } from "next/server";
import { requireAdmin } from "./auth-helpers";

/**
 * For route handlers: returns null when the caller is an admin, otherwise a 401/403 JSON response
 * to return as-is (same shape as the /api/admin routes).
 */
export async function adminOnlyResponse(): Promise<NextResponse | null> {
  try {
    await requireAdmin();
    return null;
  } catch (e) {
    const err = e as Error & { status?: number };
    return NextResponse.json({ error: err.message }, { status: err.status ?? 401 });
  }
}
