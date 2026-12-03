import { NextResponse } from "next/server";

/**
 * Emergency pause: department switching is disabled while tenant isolation
 * is being audited. Existing active-department sessions remain unchanged.
 */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Department switching is temporarily unavailable while security checks are completed." },
    { status: 503 },
  );
}
