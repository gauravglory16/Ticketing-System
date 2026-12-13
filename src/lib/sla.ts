// SLA targets by priority, in minutes. Simplification (documented in README):
// all targets run on a 24x7 clock; business-hours calendars are not implemented yet.
export const SLA_TARGETS: Record<string, { response: number; resolution: number }> = {
  P1_CRITICAL: { response: 15, resolution: 4 * 60 },
  P2_HIGH: { response: 60, resolution: 8 * 60 },
  P3_MEDIUM: { response: 4 * 60, resolution: 24 * 60 },
  P4_LOW: { response: 8 * 60, resolution: 72 * 60 },
  P5_INFORMATIONAL: { response: 24 * 60, resolution: 120 * 60 },
};

export function slaDueDates(priority: string, from = new Date()) {
  const t = SLA_TARGETS[priority] ?? SLA_TARGETS.P4_LOW;
  return {
    responseDueAt: new Date(from.getTime() + t.response * 60_000),
    resolutionDueAt: new Date(from.getTime() + t.resolution * 60_000),
  };
}

export function formatDue(due: Date | null, done: boolean, now = new Date()): { text: string; tone: "ok" | "warn" | "bad" | "met" } {
  if (done) return { text: "Met", tone: "met" };
  if (!due) return { text: "—", tone: "ok" };
  const mins = Math.round((due.getTime() - now.getTime()) / 60_000);
  const abs = Math.abs(mins);
  const d = Math.floor(abs / 1440), h = Math.floor((abs % 1440) / 60), m = abs % 60;
  const text = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  if (mins < 0) return { text: `Overdue ${text}`, tone: "bad" };
  return { text, tone: mins < 120 ? "warn" : "ok" };
}
