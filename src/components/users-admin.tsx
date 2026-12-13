"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type U = { id: string; name: string; email: string; systemRole: string; isActive: boolean };
const ROLES = ["TENANT_ADMIN","SERVICE_DESK_MANAGER","SERVICE_DESK_AGENT","L2_SUPPORT_ENGINEER","L3_SPECIALIST","CHANGE_MANAGER","PROBLEM_MANAGER","ASSET_MANAGER","APPROVER","END_USER","READ_ONLY_AUDITOR"];
const label = (r: string) => r.replaceAll("_", " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export function UsersAdmin({ initial, selfId }: { initial: U[]; selfId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", systemRole: "SERVICE_DESK_AGENT" });

  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const res = await fetch("/api/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
    const j = await res.json();
    if (!res.ok) { setMsg(j.error ?? "Failed"); return; }
    setForm({ name: "", email: "", password: "", systemRole: "SERVICE_DESK_AGENT" }); setMsg(`Created ${j.user.email}`); router.refresh();
  }
  async function patch(id: string, body: object) {
    setMsg(null);
    const res = await fetch(`/api/users/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) setMsg((await res.json()).error ?? "Failed"); router.refresh();
  }
  const inp = "border border-slate-300 rounded-md px-3 py-1.5 text-sm bg-white";
  return (
    <div className="space-y-5">
      <form onSubmit={create} className="bg-white border border-slate-200 rounded-lg p-4 grid md:grid-cols-5 gap-3 items-end">
        <label className="text-xs text-slate-500">Name<input required className={`${inp} w-full block mt-1`} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label className="text-xs text-slate-500">Email<input required type="email" className={`${inp} w-full block mt-1`} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label className="text-xs text-slate-500">Temporary password (10+ chars)<input required minLength={10} type="password" className={`${inp} w-full block mt-1`} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></label>
        <label className="text-xs text-slate-500">Role<select className={`${inp} w-full block mt-1`} value={form.systemRole} onChange={(e) => setForm({ ...form, systemRole: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select></label>
        <button className="bg-blue-600 text-white text-sm font-medium rounded-md px-3 py-2">Add user</button>
      </form>
      {msg && <p className="text-sm text-slate-600" role="status">{msg}</p>}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead><tr className="bg-slate-50 text-left text-xs text-slate-500 uppercase"><th className="px-4 py-2.5">Name</th><th className="px-4 py-2.5">Email</th><th className="px-4 py-2.5">Role</th><th className="px-4 py-2.5">Active</th></tr></thead>
          <tbody>
            {initial.map((u) => (
              <tr key={u.id} className="border-t border-slate-100">
                <td className="px-4 py-3 font-medium">{u.name}</td><td className="px-4 py-3 text-slate-600">{u.email}</td>
                <td className="px-4 py-3">
                  <select disabled={u.id === selfId} className={inp} value={u.systemRole} onChange={(e) => patch(u.id, { systemRole: e.target.value })}>
                    {[...new Set([u.systemRole, ...ROLES])].map((r) => <option key={r} value={r}>{label(r)}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3">
                  <button disabled={u.id === selfId} onClick={() => patch(u.id, { isActive: !u.isActive })} aria-label={u.isActive ? "Deactivate" : "Activate"}
                    className={`text-xs font-medium px-3 py-1 rounded-full disabled:opacity-40 ${u.isActive ? "bg-emerald-100 text-emerald-700" : "bg-slate-200 text-slate-600"}`}>
                    {u.isActive ? "Active" : "Deactivated"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
