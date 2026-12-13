import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { hasPermission } from "@/lib/permissions";
import { UsersAdmin } from "@/components/users-admin";

export default async function UsersPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (!hasPermission(session.user.systemRole, "org:manage_users")) redirect("/tickets");
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, systemRole: users.systemRole, isActive: users.isActive })
    .from(users).where(eq(users.tenantId, session.user.tenantId)).orderBy(asc(users.name));
  return (
    <div className="max-w-5xl">
      <h1 className="text-xl font-semibold text-slate-900 mb-4">Users</h1>
      <UsersAdmin initial={rows} selfId={session.user.id} />
    </div>
  );
}
