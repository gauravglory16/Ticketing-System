import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { isAgentLike } from "@/lib/permissions";
import { getDashboard } from "@/lib/dashboard";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/display";

function mins(m: number | null) {
  if (m == null) return "—";
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function Bars({ rows, color }: { rows: { label: string; n: number }[]; color: string }) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  if (!rows.length) return <p className="text-sm text-slate-400">No data yet.</p>;
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-3 text-sm">
          <span className="w-28 shrink-0 truncate text-slate-600">{r.label}</span>
          <div className="flex-1 h-3.5 bg-slate-100 rounded">
            <div className="h-full rounded" style={{ width: `${(r.n / max) * 100}%`, background: color }} />
          </div>
          <span className="w-6 text-right tabular-nums text-slate-600">{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function Trend({ data }: { data: { day: string; created: number; resolved: number }[] }) {
  const w = 560, h = 170, pad = 28;
  const max = Math.max(...data.flatMap((d) => [d.created, d.resolved]), 1) + 1;
  const x = (i: number) => pad + (i * (w - pad * 2)) / (data.length - 1);
  const y = (v: number) => h - 24 - (v / max) * (h - 44);
  const path = (k: "created" | "resolved") => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label="Tickets created and resolved over the last 14 days">
      {[0, 1, 2, 3].map((i) => <line key={i} x1={pad} x2={w - pad} y1={h - 24 - (i * (h - 44)) / 3} y2={h - 24 - (i * (h - 44)) / 3} stroke="#e2e8f0" />)}
      <path d={path("created")} fill="none" stroke="#2563c9" strokeWidth="2.2" />
      <path d={path("resolved")} fill="none" stroke="#1f8a52" strokeWidth="2.2" strokeDasharray="5 3" />
      <circle cx={pad} cy={10} r={4} fill="#2563c9" /><text x={pad + 9} y={14} fontSize="11" fill="#475569">Created</text>
      <circle cx={pad + 80} cy={10} r={4} fill="#1f8a52" /><text x={pad + 89} y={14} fontSize="11" fill="#475569">Resolved</text>
      {[0, 6, 13].map((i) => <text key={i} x={x(i)} y={h - 6} fontSize="10" fill="#94a3b8" textAnchor="middle">{data[i].day.slice(5)}</text>)}
    </svg>
  );
}

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user) return null;
  if (!isAgentLike(session.user.systemRole)) redirect("/tickets");
  const d = await getDashboard(session.user.tenantId);

  const tiles: { label: string; value: string | number; href?: string; tone?: string }[] = [
    { label: "Open tickets", value: d.open, href: "/tickets?view=open" },
    { label: "Unassigned", value: d.unassigned, href: "/tickets?view=unassigned", tone: d.unassigned ? "text-amber-600" : "" },
    { label: "Critical incidents", value: d.critical, href: "/tickets?view=critical", tone: d.critical ? "text-red-600" : "" },
    { label: "Overdue", value: d.overdue, href: "/tickets?view=overdue", tone: d.overdue ? "text-red-600" : "" },
    { label: "In progress", value: d.byStatus.IN_PROGRESS ?? 0 },
    { label: "Pending / waiting", value: (d.byStatus.PENDING ?? 0) + (d.byStatus.WAITING_FOR_CUSTOMER ?? 0) },
    { label: "Resolved", value: d.byStatus.RESOLVED ?? 0, tone: "text-emerald-600" },
    { label: "Closed", value: d.byStatus.CLOSED ?? 0 },
    { label: "SLA compliance", value: d.slaCompliancePct == null ? "—" : `${d.slaCompliancePct}%`, tone: "text-emerald-600" },
    { label: "Avg first response", value: mins(d.avgRespondMin) },
    { label: "Avg resolution", value: mins(d.avgResolveMin) },
    { label: "Total tickets", value: d.total },
  ];

  return (
    <div className="max-w-6xl">
      <h1 className="text-xl font-semibold text-slate-900 mb-4">Dashboard</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
        {tiles.map((t) => {
          const inner = (
            <div className="bg-white border border-slate-200 rounded-lg p-4 h-full hover:border-blue-400">
              <div className={`text-2xl font-bold tabular-nums ${t.tone ?? ""}`}>{t.value}</div>
              <div className="text-xs text-slate-500 mt-1">{t.label}</div>
            </div>
          );
          return t.href ? <Link key={t.label} href={t.href}>{inner}</Link> : <div key={t.label}>{inner}</div>;
        })}
      </div>
      <div className="grid md:grid-cols-3 gap-4 mb-4">
        <div className="md:col-span-2 bg-white border border-slate-200 rounded-lg p-4">
          <h2 className="text-sm font-semibold mb-2">Ticket volume — last 14 days</h2>
          <Trend data={d.trend} />
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h2 className="text-sm font-semibold mb-3">Recent activity</h2>
          <ul className="space-y-2 text-sm">
            {d.recent.map((r, i) => (
              <li key={i} className="text-slate-600">
                <span className="font-mono text-xs text-slate-400">{r.number}</span>{" "}
                {r.field === "status" ? `→ ${STATUS_LABEL[r.newValue ?? ""] ?? r.newValue}` : `${r.field} changed`}
                <div className="text-xs text-slate-400">{r.actor ?? "System"} · {r.at.toLocaleString("en-AU")}</div>
              </li>
            ))}
            {!d.recent.length && <li className="text-slate-400">No activity yet.</li>}
          </ul>
        </div>
      </div>
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4"><h2 className="text-sm font-semibold mb-3">Open by priority</h2>
          <Bars color="#c2661b" rows={d.byPriority.map((r) => ({ label: PRIORITY_LABEL[r.key] ?? r.key, n: r.n })).sort((a, b) => a.label.localeCompare(b.label))} /></div>
        <div className="bg-white border border-slate-200 rounded-lg p-4"><h2 className="text-sm font-semibold mb-3">By category</h2>
          <Bars color="#2563c9" rows={d.byCategory.map((r) => ({ label: r.key, n: r.n }))} /></div>
        <div className="bg-white border border-slate-200 rounded-lg p-4"><h2 className="text-sm font-semibold mb-3">Agent workload (open)</h2>
          <Bars color="#5b8def" rows={d.workload.map((r) => ({ label: r.key, n: r.n }))} /></div>
      </div>
    </div>
  );
}
