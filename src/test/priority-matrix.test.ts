import { describe, it, expect } from "vitest";
import { calculatePriority } from "@/lib/priority";

// Pure-function unit test for the documented default impact/urgency
// matrix (brief §6: P1 Critical ... P4 Low defaults).
describe("calculatePriority", () => {
  it("HIGH impact + HIGH urgency -> P1_CRITICAL", () => {
    expect(calculatePriority("HIGH", "HIGH")).toBe("P1_CRITICAL");
  });
  it("MEDIUM impact + HIGH urgency -> P2_HIGH", () => {
    expect(calculatePriority("MEDIUM", "HIGH")).toBe("P2_HIGH");
  });
  it("MEDIUM impact + MEDIUM urgency -> P3_MEDIUM", () => {
    expect(calculatePriority("MEDIUM", "MEDIUM")).toBe("P3_MEDIUM");
  });
  it("LOW impact + LOW urgency -> P4_LOW", () => {
    expect(calculatePriority("LOW", "LOW")).toBe("P4_LOW");
  });
});
