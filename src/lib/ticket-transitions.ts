// Controlled status transitions (brief §4): New -> Assigned -> In Progress
// -> Pending -> Resolved -> Closed, plus Waiting for Customer as a
// configurable side-state. A ticket cannot be marked Resolved without
// resolution details (category + notes), enforced here and re-checked
// server-side regardless of what the client sends.

export type TicketStatus =
  | "NEW"
  | "ASSIGNED"
  | "IN_PROGRESS"
  | "PENDING"
  | "WAITING_FOR_CUSTOMER"
  | "RESOLVED"
  | "CLOSED";

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  NEW: ["ASSIGNED", "IN_PROGRESS", "RESOLVED"],
  ASSIGNED: ["IN_PROGRESS", "PENDING", "WAITING_FOR_CUSTOMER", "RESOLVED"],
  IN_PROGRESS: ["PENDING", "WAITING_FOR_CUSTOMER", "RESOLVED"],
  PENDING: ["IN_PROGRESS", "WAITING_FOR_CUSTOMER", "RESOLVED"],
  WAITING_FOR_CUSTOMER: ["IN_PROGRESS", "PENDING", "RESOLVED"],
  RESOLVED: ["CLOSED", "IN_PROGRESS"], // reopen path
  CLOSED: ["IN_PROGRESS"], // reopen path — increments reopenCount
};

export class InvalidTransitionError extends Error {}
export class MissingResolutionDetailsError extends Error {}

export function assertValidTransition(
  from: TicketStatus,
  to: TicketStatus,
  resolution: { resolutionCategory?: string | null; resolutionNotes?: string | null }
) {
  if (from === to) return; // no-op update of other fields is fine

  if (!ALLOWED_TRANSITIONS[from]?.includes(to)) {
    throw new InvalidTransitionError(`Cannot move a ticket from ${from} to ${to}.`);
  }

  if (to === "RESOLVED") {
    if (!resolution.resolutionCategory?.trim() || !resolution.resolutionNotes?.trim()) {
      throw new MissingResolutionDetailsError(
        "A ticket cannot be marked Resolved without a resolution category and resolution notes."
      );
    }
  }
}
