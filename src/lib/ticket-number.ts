import { sql } from "drizzle-orm";
import type { db as DbType } from "@/db/client";
import type { QueryResult } from "pg";

// Generates the next sequential INC-000001 style number for a tenant.
// Must be called inside the same transaction that inserts the ticket, with
// the tenant's ticket rows locked (FOR UPDATE) for the duration. Even so,
// when no row exists yet for a brand-new tenant+prefix, concurrent
// transactions can still compute the same "next number" (there's nothing
// to lock), so the caller must also retry on a unique-constraint violation
// — see the retry loop in app/api/tickets/route.ts. Covered end to end by
// src/test/concurrency.test.ts.
export async function nextTicketNumber(
  tx: Parameters<Parameters<typeof DbType.transaction>[0]>[0],
  tenantId: string,
  prefix: "INC" | "SR" = "INC"
): Promise<string> {
  const rows = (await tx.execute(
    sql`select number from tickets where tenant_id = ${tenantId} and number like ${prefix + "-%"} order by number desc limit 1 for update`
  )) as unknown as QueryResult<{ number: string }>;

  let next = 1;
  const last = rows.rows?.[0]?.number;
  if (last) {
    const n = parseInt(last.split("-")[1] ?? "0", 10);
    if (!Number.isNaN(n)) next = n + 1;
  }
  return `${prefix}-${String(next).padStart(6, "0")}`;
}
