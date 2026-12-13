import { db } from "@/db/client";
import { tickets, priorityMatrixEntries, ticketHistory, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { nextTicketNumber } from "@/lib/ticket-number";
import { DEFAULT_PRIORITY_MATRIX } from "@/lib/priority";
import { slaDueDates } from "@/lib/sla";

// Drizzle wraps the underlying pg driver error in a DrizzleQueryError, with
// the real Postgres error code on `.cause.code`.
function getPgErrorCode(err: unknown): string | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const cause = "cause" in err ? (err as { cause?: unknown }).cause : undefined;
  if (cause && typeof cause === "object" && "code" in cause) return (cause as { code?: string }).code;
  if ("code" in err) return (err as { code?: string }).code;
  return undefined;
}

export interface NewTicketInput {
  tenantId: string;
  requesterId: string;
  actorId: string;
  shortDescription: string;
  description: string;
  impact: "LOW" | "MEDIUM" | "HIGH";
  urgency: "LOW" | "MEDIUM" | "HIGH";
  departmentId?: string;
  categoryId?: string;
  assignmentGroupId?: string;
  source: "PORTAL" | "EMAIL" | "PHONE" | "MONITORING" | "AGENT";
}

// Shared by the REST API and the inbound-email webhook so both paths apply
// exactly the same rules: server-calculated priority, SLA dates, history and
// audit rows, and collision-safe ticket numbering (retry on unique violation).
export async function createTicket(input: NewTicketInput) {
  let lastError: unknown;
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 10 + Math.random() * 40));
    try {
      return await db.transaction(async (tx) => {
        const number = await nextTicketNumber(tx, input.tenantId, "INC");
        const [entry] = await tx
          .select().from(priorityMatrixEntries)
          .where(and(eq(priorityMatrixEntries.tenantId, input.tenantId), eq(priorityMatrixEntries.impact, input.impact), eq(priorityMatrixEntries.urgency, input.urgency)))
          .limit(1);
        const priority = entry?.priority ?? DEFAULT_PRIORITY_MATRIX[input.impact][input.urgency];
        const [ticket] = await tx.insert(tickets).values({
          tenantId: input.tenantId, number,
          shortDescription: input.shortDescription, description: input.description,
          requesterId: input.requesterId, departmentId: input.departmentId, categoryId: input.categoryId,
          impact: input.impact, urgency: input.urgency, priority, status: "NEW",
          assignmentGroupId: input.assignmentGroupId, source: input.source,
          ...slaDueDates(priority),
        }).returning();
        await tx.insert(ticketHistory).values({ ticketId: ticket.id, actorId: input.actorId, field: "status", oldValue: null, newValue: "NEW" });
        await tx.insert(auditEvents).values({ tenantId: input.tenantId, actorId: input.actorId, action: "ticket.create", metadata: { ticketId: ticket.id, number: ticket.number, source: input.source } });
        return ticket;
      });
    } catch (err) {
      lastError = err;
      if (getPgErrorCode(err) === "23505") continue;
      throw err;
    }
  }
  throw lastError;
}
