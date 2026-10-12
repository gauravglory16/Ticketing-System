"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [tenantSlug, setTenantSlug] = useState("acme");
  const [email, setEmail] = useState("agent@example.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const result = await signIn("credentials", {
      tenantSlug,
      email,
      password,
      redirect: false,
    });
    setLoading(false);
    if (result?.error) {
      setError("Incorrect organisation, email, or password.");
      return;
    }
    router.push("/tickets");
    router.refresh();
  }

  return (
    <div className="flex-1 flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-xl font-semibold text-slate-900">ITSM Visor</h1>
          <p className="text-sm text-slate-500 mt-1">Sign in to your service desk</p>
        </div>

        <form onSubmit={onSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4 shadow-sm">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Organisation</label>
            <input
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
              value={tenantSlug}
              onChange={(e) => setTenantSlug(e.target.value)}
              placeholder="acme"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input
              type="email"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Password</label>
            <input
              type="password"
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-slate-900 text-white rounded-md py-2 text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <div className="mt-5 text-xs text-slate-500 bg-slate-100 border border-slate-200 rounded-md p-3 leading-relaxed">
          <strong className="text-slate-700">Seeded demo accounts</strong> (org: <code>acme</code> or{" "}
          <code>bluewave</code>, password <code>Demo!2026</code>):
          <br />
          admin@example.com · manager@example.com · agent@example.com · user@example.com
        </div>
      </div>
    </div>
  );
}
