import { describe, it, expect } from "vitest";
import { assertValidTransition, InvalidTransitionError, MissingResolutionDetailsError } from "@/lib/ticket-transitions";

describe("assertValidTransition", () => {
  it("allows New -> Assigned", () => {
    expect(() => assertValidTransition("NEW", "ASSIGNED", {})).not.toThrow();
  });

  it("rejects New -> Closed directly", () => {
    expect(() => assertValidTransition("NEW", "CLOSED", {})).toThrow(InvalidTransitionError);
  });

  it("rejects marking Resolved without resolution category/notes", () => {
    expect(() =>
      assertValidTransition("IN_PROGRESS", "RESOLVED", { resolutionCategory: "", resolutionNotes: "" })
    ).toThrow(MissingResolutionDetailsError);
  });

  it("allows Resolved when resolution details are present", () => {
    expect(() =>
      assertValidTransition("IN_PROGRESS", "RESOLVED", {
        resolutionCategory: "Hardware fault",
        resolutionNotes: "Replaced faulty NIC.",
      })
    ).not.toThrow();
  });

  it("allows reopening a Closed ticket back to In Progress", () => {
    expect(() => assertValidTransition("CLOSED", "IN_PROGRESS", {})).not.toThrow();
  });

  it("rejects Closed -> Resolved (must go via In Progress)", () => {
    expect(() => assertValidTransition("CLOSED", "RESOLVED", {})).toThrow(InvalidTransitionError);
  });
});
