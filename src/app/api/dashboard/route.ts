import { NextResponse } from "next/server";
import { requireSession } from "@/lib/api-auth";
import { isAgentLike } from "@/lib/permissions";
import { getDashboard } from "@/lib/dashboard";

export async function GET() {
  const { session, response } = await requireSession();
  if (!session) return response;
  if (!isAgentLike(session.user.systemRole)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  return NextResponse.json(await getDashboard(session.user.tenantId));
}
