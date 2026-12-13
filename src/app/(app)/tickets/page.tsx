import { auth } from "@/auth";
import { db } from "@/db/client";
import { tickets, users } from "@/db/schema";
import { and, eq, desc, ilike, or, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { isAgentLike } from "@/lib/permissions";
import { STATUS_LABEL, STATUS_COLOR, PRIORITY_LABEL, PRIORITY_COLOR } from "@/lib/display";
import { formatDue } from "@/lib/sla";
import Link from "next/link";

const OPEN = ["NEW", "ASSIGNED", "IN_PROGRESS", "PENDING", "WAITING_FOR_CUSTOMER"] as const;
const VIEWS: Record<string, string> = {
  open: "All open", mine: "My tickets", unassigned: "Unassigned", critical: "Critical (P1)",
  overdue: "Overdue", waiting: "Waiting on customer", resolved: "Resolved & closed", all: "All tickets",
};
const TONE = { ok: "text-slate-600", warn: "text-amber-600", bad: "text-red-600", met: "text-emerald-600" };

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const session = await auth();
  if (!session?.user) return null;
  const sp = await searchParams;
  const canReadAll = isAgentLike(session.user.systemRole);
  const view = sp.view && VIEWS[sp.view] ? sp.view : canReadAll ? "open" : "all";
  const q = (sp.q ?? "").trim().slice(0, 100);

  const scope: SQL[] = [eq(tickets.tenantId, session.user.tenantId)];
  if (!canReadAll) scope.push(eq(tickets.requesterId, session.user.id));

  const viewFilter: Record<string, SQL | undefined> = {
    open: inArray(tickets.status, [...OPEN]),
    mine: and(inArray(tickets.status, [...OPEN]), eq(tickets.assigneeId, session.user.id)),
    unassigned: and(inArray(tickets.status, [...OPEN]), isNull(tickets.assigneeId)),
    critical: and(inArray(tickets.status, [...OPEN]), eq(tickets.priority, "P1_CRITICAL")),
    overdue: and(inArray(tickets.status, [...OPEN]), lt(tickets.resolutionDueAt, sql`now()`)),
    waiting: eq(tickets.status, "WAITING_FOR_CUSTOMER"),
    resolved: inArray(tickets.status, ["RESOLVED", "CLOSED"]),
    all: undefined,
  };
  const searchFilter = q ? or(ilike(tickets.shortDescription, `%${q}%`), ilike(tickets.number, `%${q}%`)) : undefined;

  const rows = await db
    .select({
      id: tickets.id, number: tickets.number, shortDescription: tickets.shortDescription, status: tickets.status,
      priority: tickets.priority, createdAt: tickets.createdAt, resolutionDueAt: tickets.resolutionDueAt, assigneeName: users.name,
    })
    .from(tickets).leftJoin(users, eq(users.id, tickets.assigneeId))
    .where(and(...scope, viewFilter[view], searchFilter))
    .orderBy(desc(tickets.createdAt)).limit(200);

  // Counts for the view sidebar (agents only).
  const counts: Record<string, number> = {};
  if (canReadAll) {
    for (const k of Object.keys(VIEWS)) {
      const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(and(...scope, viewFilter[k]));
      counts[k] = r.n;
    }
  }
  const views = canReadAll ? Object.keys(VIEWS) : [];

  return (
    <div className="max-w-6xl">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold text-slate-900">{canReadAll ? VIEWS[view] : "My tickets"}</h1>
        <div className="flex gap-2">
          <form action="/tickets" className="flex gap-2">
            <input type="hidden" name="view" value={view} />
            <input name="q" defaultValue={q} placeholder="Search number or subject" className="border border-slate-300 rounded-md px-3 py-1.5 text-sm w-64 bg-white" />
          </form>
          <Link href="/tickets/new" className="bg-blue-600 text-white text-sm font-medium rounded-md px-3 py-1.5">+ New ticket</Link>
        </div>
      </div>
      <div className={canReadAll ? "grid grid-cols-[200px_1fr] gap-4 items-start" : ""}>
        {canReadAll && (
          <nav className="bg-white border border-slate-200 rounded-lg p-2 text-sm">
            {views.map((k) => (
              <Link key={k} href={`/tickets?view=${k}`} className={`flex justify-between rounded-md px-3 py-1.5 ${view === k ? "bg-blue-50 text-blue-700 font-medium" : "text-slate-600 hover:bg-slate-50"}`}>
                {VIEWS[k]}<span className="text-xs bg-slate-100 text-slate-600 rounded-full px-2">{counts[k]}</span>
              </Link>
            ))}
          </nav>
        )}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left text-xs text-slate-500 uppercase tracking-wide">
                <th className="px-4 py-2.5 font-medium">Ticket</th><th className="px-4 py-2.5 font-medium">Subject</th>
                <th className="px-4 py-2.5 font-medium">Priority</th><th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Resolution due</th><th className="px-4 py-2.5 font-medium">Assigned</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => {
                const due = formatDue(t.resolutionDueAt, t.status === "RESOLVED" || t.status === "CLOSED");
                return (
                  <tr key={t.id} className="border-t border-slate-100 hover:bg-slate-50">
                    <td className="px-4 py-3"><Link href={`/tickets/${t.id}`} className="font-mono text-xs text-slate-500">{t.number}</Link></td>
                    <td className="px-4 py-3"><Link href={`/tickets/${t.id}`} className="text-slate-900 font-medium hover:underline">{t.shortDescription}</Link></td>
                    <td className="px-4 py-3"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_COLOR[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span></td>
                    <td className="px-4 py-3"><span className={`text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLOR[t.status]}`}>{STATUS_LABEL[t.status]}</span></td>
                    <td className={`px-4 py-3 text-xs font-semibold tabular-nums ${TONE[due.tone]}`}>{due.text}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{t.assigneeName ?? "Unassigned"}</td>
                  </tr>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate-400">No tickets in this view.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
