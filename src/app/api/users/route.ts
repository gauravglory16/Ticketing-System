import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { requireSession } from "@/lib/api-auth";
import { db } from "@/db/client";
import { users, auditEvents } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { hasPermission, canAssignRole } from "@/lib/permissions";

const ROLES = [
  "TENANT_ADMIN", "SERVICE_DESK_MANAGER", "SERVICE_DESK_AGENT", "L2_SUPPORT_ENGINEER", "L3_SPECIALIST",
  "CHANGE_MANAGER", "PROBLEM_MANAGER", "ASSET_MANAGER", "APPROVER", "END_USER", "READ_ONLY_AUDITOR",
] as const;

export async function GET() {
  const { session, response } = await requireSession();
  if (!session) return response;
  if (!hasPermission(session.user.systemRole, "org:manage_users")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, systemRole: users.systemRole, isActive: users.isActive, createdAt: users.createdAt })
    .from(users).where(eq(users.tenantId, session.user.tenantId)).orderBy(asc(users.name));
  return NextResponse.json({ users: rows });
}

const createSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  password: z.string().min(10).max(200),
  systemRole: z.enum(ROLES),
});

export async function POST(req: NextRequest) {
  const { session, response } = await requireSession();
  if (!session) return response;
  if (!hasPermission(session.user.systemRole, "org:manage_users")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input", details: parsed.error.flatten() }, { status: 400 });
  const input = parsed.data;
  if (!canAssignRole(session.user.systemRole, input.systemRole)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  try {
    const [u] = await db.insert(users).values({
      tenantId: session.user.tenantId, // never from the request body
      name: input.name, email: input.email.toLowerCase(), systemRole: input.systemRole,
      passwordHash: await bcrypt.hash(input.password, 12),
    }).returning({ id: users.id, name: users.name, email: users.email, systemRole: users.systemRole, isActive: users.isActive });
    await db.insert(auditEvents).values({ tenantId: session.user.tenantId, actorId: session.user.id, action: "user.create", metadata: { userId: u.id, role: u.systemRole } });
    return NextResponse.json({ user: u }, { status: 201 });
  } catch (err) {
    const code = (err as { cause?: { code?: string } })?.cause?.code;
    if (code === "23505") return NextResponse.json({ error: "A user with that email already exists" }, { status: 409 });
    console.error("user.create failed", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}
