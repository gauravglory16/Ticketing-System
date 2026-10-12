import { auth } from "@/auth";
import { db } from "@/db/client";
import { tickets, ticketComments, ticketHistory, users } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { isAgentLike } from "@/lib/permissions";
import { TicketWorkspace } from "@/components/ticket-workspace";

export default async function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session?.user) return null;

  const [ticket] = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, id), eq(tickets.tenantId, session.user.tenantId)))
    .limit(1);

  if (!ticket) notFound();

  const canReadAll = isAgentLike(session.user.systemRole);
  if (!canReadAll && ticket.requesterId !== session.user.id) notFound();

  const [requester] = await db.select().from(users).where(eq(users.id, ticket.requesterId)).limit(1);

  const allComments = await db
    .select({ comment: ticketComments, author: users })
    .from(ticketComments)
    .leftJoin(users, eq(users.id, ticketComments.authorId))
    .where(eq(ticketComments.ticketId, ticket.id))
    .orderBy(ticketComments.createdAt);

  const comments = canReadAll ? allComments : allComments.filter((c) => !c.comment.isInternal);

  const history = await db
    .select({ history: ticketHistory, actor: users })
    .from(ticketHistory)
    .leftJoin(users, eq(users.id, ticketHistory.actorId))
    .where(eq(ticketHistory.ticketId, ticket.id))
    .orderBy(ticketHistory.createdAt);

  // Agents available to assign — tenant's own user list, agent-capable roles only shown client-side for simplicity.
  const tenantUsers = canReadAll
    ? await db.select().from(users).where(eq(users.tenantId, session.user.tenantId))
    : [];

  return (
    <TicketWorkspace
      ticket={ticket}
      requesterName={requester?.name ?? "Unknown"}
      comments={comments.map((c) => ({
        id: c.comment.id,
        body: c.comment.body,
        isInternal: c.comment.isInternal,
        createdAt: c.comment.createdAt.toISOString(),
        authorName: c.author?.name ?? "Unknown",
      }))}
      history={history.map((h) => ({
        id: h.history.id,
        field: h.history.field,
        oldValue: h.history.oldValue,
        newValue: h.history.newValue,
        createdAt: h.history.createdAt.toISOString(),
        actorName: h.actor?.name ?? "Unknown",
      }))}
      canManage={canReadAll}
      tenantUsers={tenantUsers.map((u) => ({ id: u.id, name: u.name }))}
      currentUserId={session.user.id}
    />
  );
}
