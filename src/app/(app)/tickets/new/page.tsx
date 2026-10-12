"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function NewTicketPage() {
  const router = useRouter();
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [impact, setImpact] = useState("MEDIUM");
  const [urgency, setUrgency] = useState("MEDIUM");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const res = await fetch("/api/tickets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ shortDescription, description, impact, urgency, source: "PORTAL" }),
    });

    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Failed to create ticket.");
      return;
    }
    const { ticket } = await res.json();
    router.push(`/tickets/${ticket.id}`);
    router.refresh();
  }

  return (
    <div className="max-w-xl">
      <h1 className="text-lg font-semibold text-slate-900 mb-4">New Incident</h1>
      <form onSubmit={onSubmit} className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Short description</label>
          <input
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="e.g. Can't connect to VPN"
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Description</label>
          <textarea
            className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm min-h-[100px]"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What's happening? Include any error messages."
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Impact</label>
            <select
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Urgency</label>
            <select
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm"
              value={urgency}
              onChange={(e) => setUrgency(e.target.value)}
            >
              <option value="LOW">Low</option>
              <option value="MEDIUM">Medium</option>
              <option value="HIGH">High</option>
            </select>
          </div>
        </div>
        <p className="text-xs text-slate-400">
          Priority is calculated automatically from impact and urgency once submitted.
        </p>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="bg-slate-900 text-white text-sm font-medium rounded-md px-4 py-2 disabled:opacity-50"
        >
          {loading ? "Submitting…" : "Submit ticket"}
        </button>
      </form>
    </div>
  );
}
