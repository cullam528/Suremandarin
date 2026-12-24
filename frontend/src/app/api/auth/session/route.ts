import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const headers = { "Cache-Control": "private, no-store, max-age=0" };
  // Read-only: a late guest response must not erase a newer login cookie.
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user }, { headers });
  } catch {
    return NextResponse.json({ error: "Session temporarily unavailable" }, {
      status: 503, headers: { ...headers, "Retry-After": "5" },
    });
  }
}
