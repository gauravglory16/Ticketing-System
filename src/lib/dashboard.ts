import { db } from "@/db/client";
import { tickets, users, categories, ticketHistory } from "@/db/schema";
import { and, eq, sql, desc, isNull, inArray, gte } from "drizzle-orm";

const OPEN = ["NEW", "ASSIGNED", "IN_PROGRESS", "PENDING", "WAITING_FOR_CUSTOMER"] as const;

// Every query below is scoped by tenantId, which callers take from the
// server-verified session — never from request input.
export async function getDashboard(tenantId: string) {
  const now = new Date();
  const since = new Date(now.getTime() - 14 * 86_400_000);
  const mine = eq(tickets.tenantId, tenantId);

  const byStatusRows = await db
    .select({ status: tickets.status, n: sql<number>`count(*)::int` })
    .from(tickets).where(mine).groupBy(tickets.status);
  const byStatus = Object.fromEntries(byStatusRows.map((r) => [r.status, r.n])) as Record<string, number>;

  const openFilter = and(mine, inArray(tickets.status, [...OPEN]));
  const [{ n: unassigned }] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(and(openFilter, isNull(tickets.assigneeId)));
  const [{ n: critical }] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(and(openFilter, eq(tickets.priority, "P1_CRITICAL")));
  const [{ n: overdue }] = await db.select({ n: sql<number>`count(*)::int` }).from(tickets).where(and(openFilter, sql`${tickets.resolutionDueAt} < now()`));

  const [times] = await db
    .select({
      resolvedN: sql<number>`count(${tickets.resolvedAt})::int`,
      metN: sql<number>`count(*) filter (where ${tickets.resolvedAt} is not null and ${tickets.resolutionDueAt} is not null and ${tickets.resolvedAt} <= ${tickets.resolutionDueAt})::int`,
      avgResolveMin: sql<number | null>`avg(extract(epoch from (${tickets.resolvedAt} - ${tickets.createdAt}))/60)`,
      avgRespondMin: sql<number | null>`avg(extract(epoch from (${tickets.respondedAt} - ${tickets.createdAt}))/60)`,
    })
    .from(tickets).where(mine);

  const byPriority = await db
    .select({ key: tickets.priority, n: sql<number>`count(*)::int` })
    .from(tickets).where(openFilter).groupBy(tickets.priority);

  const byCategory = await db
    .select({ key: sql<string>`coalesce(${categories.name}, 'Uncategorised')`, n: sql<number>`count(*)::int` })
    .from(tickets).leftJoin(categories, eq(categories.id, tickets.categoryId))
    .where(mine).groupBy(categories.name);

  const workload = await db
    .select({ key: users.name, n: sql<number>`count(*)::int` })
    .from(tickets).innerJoin(users, eq(users.id, tickets.assigneeId))
    .where(openFilter).groupBy(users.name);

  const created = await db
    .select({ day: sql<string>`to_char(${tickets.createdAt}, 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
    .from(tickets).where(and(mine, gte(tickets.createdAt, since))).groupBy(sql`1`);
  const resolved = await db
    .select({ day: sql<string>`to_char(${tickets.resolvedAt}, 'YYYY-MM-DD')`, n: sql<number>`count(*)::int` })
    .from(tickets).where(and(mine, gte(tickets.resolvedAt, since))).groupBy(sql`1`);
  const trend = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now.getTime() - (13 - i) * 86_400_000).toISOString().slice(0, 10);
    return { day: d, created: created.find((r) => r.day === d)?.n ?? 0, resolved: resolved.find((r) => r.day === d)?.n ?? 0 };
  });

  const recent = await db
    .select({ number: tickets.number, title: tickets.shortDescription, field: ticketHistory.field, newValue: ticketHistory.newValue, at: ticketHistory.createdAt, actor: users.name })
    .from(ticketHistory)
    .innerJoin(tickets, eq(tickets.id, ticketHistory.ticketId))
    .leftJoin(users, eq(users.id, ticketHistory.actorId))
    .where(mine).orderBy(desc(ticketHistory.createdAt)).limit(8);

  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  return {
    total,
    byStatus,
    open: OPEN.reduce((a, s) => a + (byStatus[s] ?? 0), 0),
    unassigned, critical, overdue,
    slaCompliancePct: times.resolvedN ? Math.round((times.metN / times.resolvedN) * 1000) / 10 : null,
    avgResolveMin: times.avgResolveMin == null ? null : Math.round(Number(times.avgResolveMin)),
    avgRespondMin: times.avgRespondMin == null ? null : Math.round(Number(times.avgRespondMin)),
    byPriority, byCategory, workload, trend, recent,
  };
}
