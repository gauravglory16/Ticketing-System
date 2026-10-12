// Impact x Urgency -> Priority matrix. Values are read from the tenant's
// PriorityMatrixEntry rows (admin-configurable); this default export is the
// fallback used by the seed script and as a pure-function reference the
// tests exercise directly.

export type ImpactLevel = "LOW" | "MEDIUM" | "HIGH";
export type UrgencyLevel = "LOW" | "MEDIUM" | "HIGH";
export type Priority = "P1_CRITICAL" | "P2_HIGH" | "P3_MEDIUM" | "P4_LOW" | "P5_INFORMATIONAL";

export const DEFAULT_PRIORITY_MATRIX: Record<ImpactLevel, Record<UrgencyLevel, Priority>> = {
  HIGH: {
    HIGH: "P1_CRITICAL",
    MEDIUM: "P2_HIGH",
    LOW: "P3_MEDIUM",
  },
  MEDIUM: {
    HIGH: "P2_HIGH",
    MEDIUM: "P3_MEDIUM",
    LOW: "P4_LOW",
  },
  LOW: {
    HIGH: "P3_MEDIUM",
    MEDIUM: "P4_LOW",
    LOW: "P4_LOW",
  },
};

export function calculatePriority(impact: ImpactLevel, urgency: UrgencyLevel): Priority {
  return DEFAULT_PRIORITY_MATRIX[impact][urgency];
}
