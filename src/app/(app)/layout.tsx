import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { SignOutButton } from "@/components/sign-out-button";
import { isAgentLike } from "@/lib/permissions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const agentView = isAgentLike(session.user.systemRole);

  return (
    <div className="flex-1 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="font-semibold text-slate-900">ITSM Visor</span>
            <nav className="flex items-center gap-4 text-sm">
              <Link href="/tickets" className="text-slate-600 hover:text-slate-900">
                {agentView ? "Ticket Queue" : "My Tickets"}
              </Link>
              <Link href="/tickets/new" className="text-slate-600 hover:text-slate-900">
                New Incident
              </Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-500">
              {session.user.name} ·{" "}
              <span className="text-slate-400">
                {session.user.tenantSlug} · {session.user.systemRole.replaceAll("_", " ")}
              </span>
            </span>
            <SignOutButton />
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
