import { describe, it, expect, beforeAll } from "vitest";
import { loginAs, api, type Session } from "./helpers";

let acmeAgent: Session;

beforeAll(async () => {
  acmeAgent = await loginAs("acme", "manager@example.com", "Demo!2026");
});

describe("concurrent ticket creation", () => {
  it("never issues the same ticket number twice under concurrent load", async () => {
    const CONCURRENCY = 15;
    const results = await Promise.all(
      Array.from({ length: CONCURRENCY }, (_, i) =>
        api(acmeAgent, "/api/tickets", {
          method: "POST",
          body: JSON.stringify({
            shortDescription: `Concurrency test ${i}`,
            description: "Fired concurrently to check for duplicate ticket numbers.",
            impact: "LOW",
            urgency: "LOW",
          }),
        })
      )
    );

    const numbers = results.map((r) => r.body?.ticket?.number).filter(Boolean);
    expect(numbers.length).toBe(CONCURRENCY); // all succeeded
    expect(new Set(numbers).size).toBe(CONCURRENCY); // all unique
  });
});
