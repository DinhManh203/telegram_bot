import { NextResponse } from "next/server";
import { getAuthConfigStatus, isAuthenticated } from "@/lib/auth";

export async function GET() {
  const status = getAuthConfigStatus();
  return NextResponse.json({
    ...status,
    authenticated: await isAuthenticated(),
  });
}
