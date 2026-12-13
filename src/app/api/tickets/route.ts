import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { tickets } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { hasPermission, isAgentLike } from "@/lib/permissions";
import { createTicket } from "@/lib/create-ticket";

const createTicketSchema = z.object({
  shortDescription: z.string().min(3).max(200),
  description: z.string().min(1).max(10000),
  impact: z.enum(["LOW", "MEDIUM", "HIGH"]),
  urgency: z.enum(["LOW", "MEDIUM", "HIGH"]),
  departmentId: z.string().optional(),
  categoryId: z.string().optional(),
  assignmentGroupId: z.string().optional(),
  source: z.enum(["PORTAL", "EMAIL", "PHONE", "MONITORING", "AGENT"]).default("PORTAL"),
});

// GET /api/tickets — tenant-scoped ticket queue.
// Agents/managers/admins see every ticket in their own tenant; an END_USER
// (or any role without ticket:read:all) only sees tickets they raised.
// tenantId always comes from the session, never from a query param —
// this is what makes cross-tenant access impossible even if a caller
// tries to pass another tenant's id.
export async function GET() {
  const { session, response } = await requireSession();
  if (!session) return response;

  const canReadAll = isAgentLike(session.user.systemRole);

  const rows = await db
    .select()
    .from(tickets)
    .where(
      canReadAll
        ? eq(tickets.tenantId, session.user.tenantId)
        : and(eq(tickets.tenantId, session.user.tenantId), eq(tickets.requesterId, session.user.id))
    )
    .orderBy(desc(tickets.createdAt));

  return NextResponse.json({ tickets: rows });
}

// POST /api/tickets — create an incident. Priority is always calculated
// server-side from the tenant's configured impact/urgency matrix; the
// client cannot set priority directly on creation.
export async function POST(req: NextRequest) {
  const { session, response } = await requireSession();
  if (!session) return response;

  if (!hasPermission(session.user.systemRole, "ticket:create")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const parsed = createTicketSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  }

  try {
    const ticket = await createTicket({
      ...parsed.data,
      tenantId: session.user.tenantId,
      requesterId: session.user.id,
      actorId: session.user.id,
    });
    return NextResponse.json({ ticket }, { status: 201 });
  } catch (err) {
    console.error("ticket.create failed", err);
    return NextResponse.json({ error: "Failed to create ticket" }, { status: 500 });
  }
}
