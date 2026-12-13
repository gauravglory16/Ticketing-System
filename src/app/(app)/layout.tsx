import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/sign-out-button";
import { isAgentLike, hasPermission } from "@/lib/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  const role = session.user.systemRole;
  const agentView = isAgentLike(role);
  const link = "block rounded-md px-3 py-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white";

  return (
    <div className="flex-1 flex min-h-screen bg-slate-100">
      <aside className="w-56 shrink-0 bg-[#14213D] text-white flex flex-col">
        <div className="px-4 py-4 flex items-center gap-2 font-semibold">
          <span className="w-7 h-7 rounded-md bg-blue-600 flex items-center justify-center text-xs font-bold">IV</span>
          ITSM Visor
        </div>
        <nav className="px-2 space-y-1 mt-2">
          {agentView && <Link href="/dashboard" className={link}>Dashboard</Link>}
          <Link href="/tickets" className={link}>{agentView ? "Tickets" : "My tickets"}</Link>
          <Link href="/tickets/new" className={link}>New ticket</Link>
          {hasPermission(role, "org:manage_users") && <Link href="/admin/users" className={link}>Users</Link>}
        </nav>
        <div className="mt-auto p-3 text-xs text-slate-400 border-t border-white/10">
          <div className="text-slate-200 font-medium truncate">{session.user.name}</div>
          <div className="truncate">{session.user.tenantSlug} · {role.replaceAll("_", " ").toLowerCase()}</div>
          <div className="mt-2"><SignOutButton /></div>
        </div>
      </aside>
      <main className="flex-1 min-w-0 px-6 py-6">{children}</main>
    </div>
  );
}
