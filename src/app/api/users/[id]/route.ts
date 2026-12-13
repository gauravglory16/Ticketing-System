import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { users, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { hasPermission, canAssignRole } from "@/lib/permissions";

const patchSchema = z.object({
  isActive: z.boolean().optional(),
  systemRole: z.enum(["TENANT_ADMIN","SERVICE_DESK_MANAGER","SERVICE_DESK_AGENT","L2_SUPPORT_ENGINEER","L3_SPECIALIST","CHANGE_MANAGER","PROBLEM_MANAGER","ASSET_MANAGER","APPROVER","END_USER","READ_ONLY_AUDITOR"]).optional(),
}).refine((v) => v.isActive !== undefined || v.systemRole !== undefined, { message: "Nothing to update" });

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { session, response } = await requireSession();
  if (!session) return response;
  if (!hasPermission(session.user.systemRole, "org:manage_users")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { id } = await ctx.params;
  const parsed = patchSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });

  // Scoped to the caller's own tenant: another tenant's user id looks like "not found".
  const [target] = await db.select().from(users).where(and(eq(users.id, id), eq(users.tenantId, session.user.tenantId))).limit(1);
  if (!target) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (target.id === session.user.id) return NextResponse.json({ error: "You can't change your own role or active state" }, { status: 409 });
  if (target.systemRole === "TENANT_ADMIN" && !canAssignRole(session.user.systemRole, "TENANT_ADMIN")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (parsed.data.systemRole && !canAssignRole(session.user.systemRole, parsed.data.systemRole)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const [u] = await db.update(users).set({ ...parsed.data, updatedAt: new Date() }).where(eq(users.id, id))
    .returning({ id: users.id, name: users.name, email: users.email, systemRole: users.systemRole, isActive: users.isActive });
  await db.insert(auditEvents).values({ tenantId: session.user.tenantId, actorId: session.user.id, action: "user.update", metadata: { userId: id, changes: parsed.data } });
  return NextResponse.json({ user: u });
}
