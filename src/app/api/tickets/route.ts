import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { tickets, priorityMatrixEntries, ticketHistory, auditEvents } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { hasPermission, isAgentLike } from "@/lib/permissions";
import { nextTicketNumber } from "@/lib/ticket-number";
import { DEFAULT_PRIORITY_MATRIX } from "@/lib/priority";

// Drizzle wraps the underlying pg driver error in a DrizzleQueryError,
// putting the real Postgres error code on `.cause.code`. This helper
// handles both shapes without resorting to `any`.
function getPgErrorCode(err: unknown): string | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const cause = "cause" in err ? (err as { cause?: unknown }).cause : undefined;
  if (cause && typeof cause === "object" && "code" in cause) {
    return (cause as { code?: string }).code;
  }
  if ("code" in err) return (err as { code?: string }).code;
  return undefined;
}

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
  const input = parsed.data;

  // Up to 10 attempts to absorb a race on the ticket-number unique
  // constraint (see lib/ticket-number.ts for why this can happen — under
  // concurrent creation with no existing row yet to lock, several
  // transactions can compute the same "next number" before any commits).
  // A tiny jittered backoff avoids every retry re-colliding in lockstep.
  let lastError: unknown;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 10 + Math.random() * 40));
    }
    try {
      const result = await db.transaction(async (tx) => {
        const number = await nextTicketNumber(tx, session.user.tenantId, "INC");

        const [matrixEntry] = await tx
          .select()
          .from(priorityMatrixEntries)
          .where(
            and(
              eq(priorityMatrixEntries.tenantId, session.user.tenantId),
              eq(priorityMatrixEntries.impact, input.impact),
              eq(priorityMatrixEntries.urgency, input.urgency)
            )
          )
          .limit(1);

        const priority = matrixEntry?.priority ?? DEFAULT_PRIORITY_MATRIX[input.impact][input.urgency];

        const [ticket] = await tx
          .insert(tickets)
          .values({
            tenantId: session.user.tenantId,
            number,
            shortDescription: input.shortDescription,
            description: input.description,
            requesterId: session.user.id,
            departmentId: input.departmentId,
            categoryId: input.categoryId,
            impact: input.impact,
            urgency: input.urgency,
            priority,
            status: "NEW",
            assignmentGroupId: input.assignmentGroupId,
            source: input.source,
          })
          .returning();

        await tx.insert(ticketHistory).values({
          ticketId: ticket.id,
          actorId: session.user.id,
          field: "status",
          oldValue: null,
          newValue: "NEW",
        });

        await tx.insert(auditEvents).values({
          tenantId: session.user.tenantId,
          actorId: session.user.id,
          action: "ticket.create",
          metadata: { ticketId: ticket.id, number: ticket.number },
        });

        return ticket;
      });

      return NextResponse.json({ ticket: result }, { status: 201 });
    } catch (err: unknown) {
      lastError = err;
      // Postgres unique_violation on the (tenantId, number) index. Drizzle
      // wraps the underlying pg error in a DrizzleQueryError, so the real
      // Postgres error code lives on `.cause.code`, not `.code` directly —
      // checking only the top-level property (an earlier version of this
      // code did) silently skipped the retry and 500'd on every collision.
      // Caught by the concurrency test in src/test/concurrency.test.ts.
      const pgCode = getPgErrorCode(err);
      if (pgCode === "23505") continue;
      console.error("ticket.create failed", err);
      return NextResponse.json({ error: "Failed to create ticket" }, { status: 500 });
    }
  }

  console.error("ticket.create failed after retries", lastError);
  return NextResponse.json({ error: "Failed to create ticket after retries" }, { status: 500 });
}
