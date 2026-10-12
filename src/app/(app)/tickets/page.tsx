import { auth } from "@/auth";
import { db } from "@/db/client";
import { tickets, users } from "@/db/schema";
import { and, eq, desc } from "drizzle-orm";
import { isAgentLike } from "@/lib/permissions";
import { STATUS_LABEL, STATUS_COLOR, PRIORITY_LABEL, PRIORITY_COLOR } from "@/lib/display";
import Link from "next/link";

export default async function TicketsPage() {
  const session = await auth();
  if (!session?.user) return null;

  const canReadAll = isAgentLike(session.user.systemRole);

  const rows = await db
    .select({
      id: tickets.id,
      number: tickets.number,
      shortDescription: tickets.shortDescription,
      status: tickets.status,
      priority: tickets.priority,
      createdAt: tickets.createdAt,
      assigneeName: users.name,
    })
    .from(tickets)
    .leftJoin(users, eq(users.id, tickets.assigneeId))
    .where(
      canReadAll
        ? eq(tickets.tenantId, session.user.tenantId)
        : and(eq(tickets.tenantId, session.user.tenantId), eq(tickets.requesterId, session.user.id))
    )
    .orderBy(desc(tickets.createdAt));

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-slate-900">
          {canReadAll ? "Ticket Queue" : "My Tickets"}
        </h1>
        <Link
          href="/tickets/new"
          className="bg-slate-900 text-white text-sm font-medium rounded-md px-3 py-1.5"
        >
          + New Incident
        </Link>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-left text-xs text-slate-500 uppercase tracking-wide">
              <th className="px-4 py-2.5 font-medium">Ticket</th>
              <th className="px-4 py-2.5 font-medium">Subject</th>
              <th className="px-4 py-2.5 font-medium">Priority</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Assigned</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-4 py-3">
                  <Link href={`/tickets/${t.id}`} className="font-mono text-xs text-slate-500">
                    {t.number}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <Link href={`/tickets/${t.id}`} className="text-slate-900 hover:underline">
                    {t.shortDescription}
                  </Link>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_COLOR[t.priority]}`}>
                    {PRIORITY_LABEL[t.priority]}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLOR[t.status]}`}>
                    {STATUS_LABEL[t.status]}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-500 text-xs">{t.assigneeName ?? "Unassigned"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-slate-400 text-sm">
                  No tickets yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
