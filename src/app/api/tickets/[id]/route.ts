import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { tickets, ticketHistory, ticketComments, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { hasPermission, isAgentLike } from "@/lib/permissions";
import { assertValidTransition, InvalidTransitionError, MissingResolutionDetailsError } from "@/lib/ticket-transitions";

// Loads a ticket scoped to the caller's own tenant. This is the one place
// tenant isolation is enforced for single-ticket access: the WHERE clause
// always includes tenantId from the session, so a ticket id that belongs
// to another tenant simply doesn't match any row — it 404s, it never 403s
// in a way that would leak whether the id exists elsewhere.
async function loadScopedTicket(tenantId: string, ticketId: string) {
  const [ticket] = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, ticketId), eq(tickets.tenantId, tenantId)))
    .limit(1);
  return ticket ?? null;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;

  const ticket = await loadScopedTicket(session.user.tenantId, id);
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (!isAgentLike(session.user.systemRole) && ticket.requesterId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const comments = await db
    .select()
    .from(ticketComments)
    .where(eq(ticketComments.ticketId, ticket.id))
    .orderBy(ticketComments.createdAt);

  const history = await db
    .select()
    .from(ticketHistory)
    .where(eq(ticketHistory.ticketId, ticket.id))
    .orderBy(ticketHistory.createdAt);

  const visibleComments = isAgentLike(session.user.systemRole)
    ? comments
    : comments.filter((c) => !c.isInternal);

  return NextResponse.json({ ticket, comments: visibleComments, history });
}

const updateSchema = z.object({
  status: z.enum(["NEW", "ASSIGNED", "IN_PROGRESS", "PENDING", "WAITING_FOR_CUSTOMER", "RESOLVED", "CLOSED"]).optional(),
  priority: z.enum(["P1_CRITICAL", "P2_HIGH", "P3_MEDIUM", "P4_LOW", "P5_INFORMATIONAL"]).optional(),
  assigneeId: z.string().nullable().optional(),
  resolutionCategory: z.string().optional(),
  resolutionNotes: z.string().optional(),
  closureCode: z.string().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;

  const ticket = await loadScopedTicket(session.user.tenantId, id);
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const parsed = updateSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;

  // Permission checks per field being changed.
  if (input.status && !hasPermission(session.user.systemRole, "ticket:update:status")) {
    return NextResponse.json({ error: "Forbidden: cannot change status" }, { status: 403 });
  }
  if (input.priority && !hasPermission(session.user.systemRole, "ticket:update:priority")) {
    return NextResponse.json({ error: "Forbidden: cannot change priority" }, { status: 403 });
  }
  if (input.assigneeId !== undefined && !hasPermission(session.user.systemRole, "ticket:assign")) {
    return NextResponse.json({ error: "Forbidden: cannot assign tickets" }, { status: 403 });
  }

  if (input.status) {
    try {
      assertValidTransition(ticket.status, input.status, {
        resolutionCategory: input.resolutionCategory ?? ticket.resolutionCategory,
        resolutionNotes: input.resolutionNotes ?? ticket.resolutionNotes,
      });
    } catch (e) {
      if (e instanceof InvalidTransitionError) {
        return NextResponse.json({ error: e.message }, { status: 409 });
      }
      if (e instanceof MissingResolutionDetailsError) {
        return NextResponse.json({ error: e.message }, { status: 422 });
      }
      throw e;
    }
  }

  // If the assignee is being set and the ticket is still New, it's
  // reasonable to auto-advance to Assigned — but never silently resolve
  // or close anything. Only applies when the caller didn't already send
  // an explicit status.
  let effectiveStatus = input.status;
  if (!effectiveStatus && input.assigneeId && ticket.status === "NEW") {
    effectiveStatus = "ASSIGNED";
  }

  const updated = await db.transaction(async (tx) => {
    const historyRows: (typeof ticketHistory.$inferInsert)[] = [];

    if (effectiveStatus && effectiveStatus !== ticket.status) {
      historyRows.push({
        ticketId: ticket.id,
        actorId: session.user.id,
        field: "status",
        oldValue: ticket.status,
        newValue: effectiveStatus,
      });
    }
    if (input.priority && input.priority !== ticket.priority) {
      historyRows.push({
        ticketId: ticket.id,
        actorId: session.user.id,
        field: "priority",
        oldValue: ticket.priority,
        newValue: input.priority,
      });
    }
    if (input.assigneeId !== undefined && input.assigneeId !== ticket.assigneeId) {
      historyRows.push({
        ticketId: ticket.id,
        actorId: session.user.id,
        field: "assignee",
        oldValue: ticket.assigneeId,
        newValue: input.assigneeId,
      });
    }

    const reopening = ticket.status === "CLOSED" && effectiveStatus === "IN_PROGRESS";

    const [row] = await tx
      .update(tickets)
      .set({
        status: effectiveStatus ?? ticket.status,
        priority: input.priority ?? ticket.priority,
        assigneeId: input.assigneeId === undefined ? ticket.assigneeId : input.assigneeId,
        resolutionCategory: input.resolutionCategory ?? ticket.resolutionCategory,
        resolutionNotes: input.resolutionNotes ?? ticket.resolutionNotes,
        closureCode: input.closureCode ?? ticket.closureCode,
        reopenCount: reopening ? ticket.reopenCount + 1 : ticket.reopenCount,
        resolvedAt: effectiveStatus === "RESOLVED" ? new Date() : ticket.resolvedAt,
        closedAt: effectiveStatus === "CLOSED" ? new Date() : ticket.closedAt,
        updatedAt: new Date(),
      })
      .where(and(eq(tickets.id, ticket.id), eq(tickets.tenantId, session.user.tenantId)))
      .returning();

    if (historyRows.length) {
      await tx.insert(ticketHistory).values(historyRows);
    }

    await tx.insert(auditEvents).values({
      tenantId: session.user.tenantId,
      actorId: session.user.id,
      action: "ticket.update",
      metadata: { ticketId: ticket.id, changes: Object.keys(input) },
    });

    return row;
  });

  return NextResponse.json({ ticket: updated });
}
