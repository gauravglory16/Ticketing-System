"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { STATUS_LABEL, STATUS_COLOR, PRIORITY_LABEL, PRIORITY_COLOR } from "@/lib/display";

type Ticket = {
  id: string;
  number: string;
  shortDescription: string;
  description: string;
  status: string;
  priority: string;
  impact: string;
  urgency: string;
  assigneeId: string | null;
  resolutionCategory: string | null;
  resolutionNotes: string | null;
  reopenCount: number;
};

type Comment = {
  id: string;
  body: string;
  isInternal: boolean;
  createdAt: string;
  authorName: string;
};

type HistoryEntry = {
  id: string;
  field: string;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actorName: string;
};

const STATUS_OPTIONS = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
];

export function TicketWorkspace(props: {
  ticket: Ticket;
  requesterName: string;
  comments: Comment[];
  history: HistoryEntry[];
  canManage: boolean;
  tenantUsers: { id: string; name: string }[];
  currentUserId: string;
}) {
  const router = useRouter();
  const { ticket, requesterName, comments, history, canManage, tenantUsers } = props;

  const [status, setStatus] = useState(ticket.status);
  const [assigneeId, setAssigneeId] = useState(ticket.assigneeId ?? "");
  const [resolutionCategory, setResolutionCategory] = useState(ticket.resolutionCategory ?? "");
  const [resolutionNotes, setResolutionNotes] = useState(ticket.resolutionNotes ?? "");
  const [newComment, setNewComment] = useState("");
  const [isInternal, setIsInternal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showResolutionFields, setShowResolutionFields] = useState(status === "RESOLVED");

  async function patchTicket(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/tickets/${ticket.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Update failed.");
      return false;
    }
    router.refresh();
    return true;
  }

  async function onStatusChange(next: string) {
    if (next === "RESOLVED") {
      setShowResolutionFields(true);
      setStatus(next);
      return; // wait for resolution fields + explicit save
    }
    setShowResolutionFields(false);
    const ok = await patchTicket({ status: next });
    if (ok) setStatus(next);
  }

  async function onSaveResolution() {
    const ok = await patchTicket({ status: "RESOLVED", resolutionCategory, resolutionNotes });
    if (ok) setShowResolutionFields(false);
  }

  async function onAssigneeChange(next: string) {
    const ok = await patchTicket({ assigneeId: next || null });
    if (ok) setAssigneeId(next);
  }

  async function onAddComment() {
    if (!newComment.trim()) return;
    setSaving(true);
    setError(null);
    const res = await fetch(`/api/tickets/${ticket.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: newComment, isInternal }),
    });
    setSaving(false);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? "Failed to post comment.");
      return;
    }
    setNewComment("");
    router.refresh();
  }

  return (
    <div className="grid grid-cols-3 gap-6">
      <div className="col-span-2 space-y-4">
        <div>
          <div className="text-xs font-mono text-slate-400 mb-1">{ticket.number}</div>
          <h1 className="text-xl font-semibold text-slate-900">{ticket.shortDescription}</h1>
          <p className="text-sm text-slate-500 mt-2 whitespace-pre-wrap">{ticket.description}</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">Conversation</h2>
          <div className="space-y-3">
            {comments.map((c) => (
              <div
                key={c.id}
                className={`rounded-md p-3 text-sm ${
                  c.isInternal ? "bg-amber-50 border border-dashed border-amber-300" : "bg-slate-50"
                }`}
              >
                <div className="flex justify-between text-xs text-slate-500 mb-1">
                  <span>
                    {c.authorName}
                    {c.isInternal && <span className="text-amber-700 font-medium"> · internal note</span>}
                  </span>
                  <span>{new Date(c.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-slate-800 whitespace-pre-wrap">{c.body}</div>
              </div>
            ))}
            {comments.length === 0 && <p className="text-sm text-slate-400">No comments yet.</p>}
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            <textarea
              className="w-full border border-slate-300 rounded-md px-3 py-2 text-sm min-h-[80px]"
              placeholder="Write a reply…"
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
            />
            <div className="flex items-center justify-between mt-2">
              {canManage ? (
                <label className="flex items-center gap-2 text-xs text-slate-500">
                  <input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} />
                  Internal note (not visible to requester)
                </label>
              ) : (
                <span />
              )}
              <button
                onClick={onAddComment}
                disabled={saving}
                className="bg-slate-900 text-white text-sm font-medium rounded-md px-4 py-1.5 disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-3">Activity history</h2>
          <div className="space-y-2">
            {history.map((h) => (
              <div key={h.id} className="text-xs text-slate-500 flex justify-between border-b border-slate-50 pb-1.5">
                <span>
                  <strong className="text-slate-700">{h.actorName}</strong> changed{" "}
                  <strong className="text-slate-700">{h.field}</strong>
                  {h.oldValue ? ` from “${h.oldValue}”` : ""} to “{h.newValue}”
                </span>
                <span>{new Date(h.createdAt).toLocaleString()}</span>
              </div>
            ))}
            {history.length === 0 && <p className="text-sm text-slate-400">No changes yet.</p>}
          </div>
        </div>
      </div>

      <div className="space-y-4">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-md p-3">{error}</div>
        )}

        <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
          <div>
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${PRIORITY_COLOR[ticket.priority]}`}>
              {PRIORITY_LABEL[ticket.priority]}
            </span>
            <span className={`ml-2 text-xs font-medium px-2 py-0.5 rounded-full ${STATUS_COLOR[status]}`}>
              {STATUS_LABEL[status]}
            </span>
          </div>

          <div className="text-xs text-slate-500 space-y-1 pt-2 border-t border-slate-100">
            <div>
              <span className="text-slate-400">Requester:</span> {requesterName}
            </div>
            <div>
              <span className="text-slate-400">Impact:</span> {ticket.impact}
            </div>
            <div>
              <span className="text-slate-400">Urgency:</span> {ticket.urgency}
            </div>
            {ticket.reopenCount > 0 && (
              <div>
                <span className="text-slate-400">Reopened:</span> {ticket.reopenCount}×
              </div>
            )}
          </div>

          {canManage && (
            <div className="pt-2 border-t border-slate-100 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                <select
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm"
                  value={status}
                  onChange={(e) => onStatusChange(e.target.value)}
                  disabled={saving}
                >
                  {STATUS_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
                </select>
              </div>

              {showResolutionFields && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-md p-3 space-y-2">
                  <p className="text-xs text-emerald-800">
                    Resolution category and notes are required to mark this ticket Resolved.
                  </p>
                  <input
                    className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm"
                    placeholder="Resolution category (e.g. User error, Hardware fault)"
                    value={resolutionCategory}
                    onChange={(e) => setResolutionCategory(e.target.value)}
                  />
                  <textarea
                    className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm min-h-[60px]"
                    placeholder="Resolution notes"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                  />
                  <button
                    onClick={onSaveResolution}
                    disabled={saving}
                    className="w-full bg-emerald-700 text-white text-sm font-medium rounded-md py-1.5 disabled:opacity-50"
                  >
                    Mark Resolved
                  </button>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Assigned to</label>
                <select
                  className="w-full border border-slate-300 rounded-md px-2 py-1.5 text-sm"
                  value={assigneeId}
                  onChange={(e) => onAssigneeChange(e.target.value)}
                  disabled={saving}
                >
                  <option value="">Unassigned</option>
                  {tenantUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
