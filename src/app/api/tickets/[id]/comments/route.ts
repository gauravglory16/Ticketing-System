import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { tickets, ticketComments, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { hasPermission, isAgentLike } from "@/lib/permissions";

const createCommentSchema = z.object({
  body: z.string().min(1).max(10000),
  isInternal: z.boolean().default(false),
});

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (!session) return response;
  const { id } = await params;

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, id), eq(tickets.tenantId, session.user.tenantId)))
    .limit(1);

  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // An end user can only comment on their own ticket; agents can comment
  // on any ticket in the tenant.
  if (!isAgentLike(session.user.systemRole) && ticket.requesterId !== session.user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = createCommentSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  }
  const input = parsed.data;

  // Internal notes require the internal-comment permission regardless of
  // what the client claims — an end user cannot flip isInternal:true on
  // themselves and have it silently hidden from other customers; it's
  // simply rejected.
  if (input.isInternal && !hasPermission(session.user.systemRole, "ticket:comment:internal")) {
    return NextResponse.json({ error: "Forbidden: cannot add internal notes" }, { status: 403 });
  }
  if (!input.isInternal && !hasPermission(session.user.systemRole, "ticket:comment:public")) {
    return NextResponse.json({ error: "Forbidden: cannot comment" }, { status: 403 });
  }

  const [comment] = await db
    .insert(ticketComments)
    .values({
      ticketId: ticket.id,
      authorId: session.user.id,
      body: input.body,
      isInternal: input.isInternal,
    })
    .returning();

  // First reply from an agent sets respondedAt, for future SLA reporting.
  if (isAgentLike(session.user.systemRole) && !ticket.respondedAt) {
    await db.update(tickets).set({ respondedAt: new Date() }).where(eq(tickets.id, ticket.id));
  }

  await db.insert(auditEvents).values({
    tenantId: session.user.tenantId,
    actorId: session.user.id,
    action: "ticket.comment",
    metadata: { ticketId: ticket.id, isInternal: input.isInternal },
  });

  return NextResponse.json({ comment }, { status: 201 });
}
