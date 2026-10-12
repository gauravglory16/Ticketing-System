export const STATUS_LABEL: Record<string, string> = {
  NEW: "New",
  ASSIGNED: "Assigned",
  IN_PROGRESS: "In Progress",
  PENDING: "Pending",
  WAITING_FOR_CUSTOMER: "Waiting for Customer",
  RESOLVED: "Resolved",
  CLOSED: "Closed",
};

export const STATUS_COLOR: Record<string, string> = {
  NEW: "bg-sky-100 text-sky-700",
  ASSIGNED: "bg-indigo-100 text-indigo-700",
  IN_PROGRESS: "bg-blue-100 text-blue-700",
  PENDING: "bg-amber-100 text-amber-700",
  WAITING_FOR_CUSTOMER: "bg-purple-100 text-purple-700",
  RESOLVED: "bg-emerald-100 text-emerald-700",
  CLOSED: "bg-slate-200 text-slate-600",
};

export const PRIORITY_LABEL: Record<string, string> = {
  P1_CRITICAL: "P1 Critical",
  P2_HIGH: "P2 High",
  P3_MEDIUM: "P3 Medium",
  P4_LOW: "P4 Low",
  P5_INFORMATIONAL: "P5 Informational",
};

export const PRIORITY_COLOR: Record<string, string> = {
  P1_CRITICAL: "bg-red-100 text-red-700",
  P2_HIGH: "bg-orange-100 text-orange-700",
  P3_MEDIUM: "bg-amber-100 text-amber-700",
  P4_LOW: "bg-slate-100 text-slate-600",
  P5_INFORMATIONAL: "bg-slate-100 text-slate-500",
};
