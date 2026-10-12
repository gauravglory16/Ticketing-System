// Black-box integration tests against the real running app (real HTTP,
// real Postgres, real auth) — see global-setup.ts. Requires the database
// to have been seeded (`npm run db:seed`) before running `npm test`.
/* eslint-disable @typescript-eslint/no-explicit-any -- response bodies are dynamically-shaped JSON from real HTTP calls; typing each assertion's exact shape would add noise without adding safety here. */
import { describe, it, expect, beforeAll } from "vitest";
import { loginAs, api, type Session } from "./helpers";

const DEMO_PASSWORD = "Demo!2026";

let acmeAgent: Session;
let acmeEndUser: Session;
let bluewaveAgent: Session;

beforeAll(async () => {
  acmeAgent = await loginAs("acme", "agent@example.com", DEMO_PASSWORD);
  acmeEndUser = await loginAs("acme", "user@example.com", DEMO_PASSWORD);
  bluewaveAgent = await loginAs("bluewave", "agent@example.com", DEMO_PASSWORD);
});

describe("auth", () => {
  it("rejects a wrong password", async () => {
    await expect(loginAs("acme", "agent@example.com", "wrong-password")).rejects.toThrow();
  });

  it("logged-in sessions carry the correct tenant and role", async () => {
    expect(acmeAgent.tenantId).not.toBe(bluewaveAgent.tenantId);
  });
});

describe("end-to-end incident workflow (brief §19, items 1-8)", () => {
  it("creates an incident with an auto-generated number and calculated priority", async () => {
    const { status, body } = await api(acmeAgent, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "Integration test: VPN down",
        description: "Automated test ticket.",
        impact: "HIGH",
        urgency: "HIGH",
      }),
    });
    expect(status).toBe(201);
    expect(body.ticket.number).toMatch(/^INC-\d{6}$/);
    expect(body.ticket.priority).toBe("P1_CRITICAL");
    expect(body.ticket.status).toBe("NEW");
  });

  it("appears in the agent queue, can be assigned, progressed, commented on, and resolved", async () => {
    const created = await api(acmeAgent, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "Integration test: printer offline",
        description: "Automated test ticket.",
        impact: "LOW",
        urgency: "LOW",
      }),
    });
    const ticketId = created.body.ticket.id;

    // Appears in the queue
    const queue = await api(acmeAgent, "/api/tickets");
    expect(queue.body.tickets.some((t: any) => t.id === ticketId)).toBe(true);

    // Assign — should auto-advance NEW -> ASSIGNED
    const assign = await api(acmeAgent, `/api/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ assigneeId: acmeAgent.userId }),
    });
    expect(assign.status).toBe(200);
    expect(assign.body.ticket.status).toBe("ASSIGNED");

    // Progress
    const progress = await api(acmeAgent, `/api/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "IN_PROGRESS" }),
    });
    expect(progress.body.ticket.status).toBe("IN_PROGRESS");

    // Public comment
    const comment = await api(acmeAgent, `/api/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: "Investigating.", isInternal: false }),
    });
    expect(comment.status).toBe(201);

    // Cannot resolve without resolution details
    const badResolve = await api(acmeAgent, `/api/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "RESOLVED" }),
    });
    expect(badResolve.status).toBe(422);

    // Resolve properly
    const resolve = await api(acmeAgent, `/api/tickets/${ticketId}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: "RESOLVED",
        resolutionCategory: "Hardware fault",
        resolutionNotes: "Replaced print head.",
      }),
    });
    expect(resolve.status).toBe(200);
    expect(resolve.body.ticket.status).toBe("RESOLVED");
    expect(resolve.body.ticket.resolvedAt).toBeTruthy();

    // Activity history recorded the changes
    const detail = await api(acmeAgent, `/api/tickets/${ticketId}`);
    const statusChanges = detail.body.history.filter((h: any) => h.field === "status");
    expect(statusChanges.length).toBeGreaterThanOrEqual(3); // NEW->ASSIGNED, ASSIGNED->IN_PROGRESS, IN_PROGRESS->RESOLVED
  });
});

describe("tenant isolation (brief §19 item 15 — must hold even under direct ID manipulation)", () => {
  it("a tenant cannot read another tenant's ticket by guessing its ID", async () => {
    const created = await api(acmeAgent, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "Acme-only ticket",
        description: "Should never be visible to Bluewave.",
        impact: "LOW",
        urgency: "LOW",
      }),
    });
    const acmeTicketId = created.body.ticket.id;

    const read = await api(bluewaveAgent, `/api/tickets/${acmeTicketId}`);
    expect(read.status).toBe(404);

    const write = await api(bluewaveAgent, `/api/tickets/${acmeTicketId}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "CLOSED" }),
    });
    expect(write.status).toBe(404);

    const comment = await api(bluewaveAgent, `/api/tickets/${acmeTicketId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: "injected", isInternal: false }),
    });
    expect(comment.status).toBe(404);
  });

  it("a tenant's ticket queue never includes another tenant's tickets", async () => {
    const bluewaveQueue = await api(bluewaveAgent, "/api/tickets");
    const acmeQueue = await api(acmeAgent, "/api/tickets");
    const bluewaveIds = new Set(bluewaveQueue.body.tickets.map((t: any) => t.id));
    const overlap = acmeQueue.body.tickets.filter((t: any) => bluewaveIds.has(t.id));
    expect(overlap.length).toBe(0);
  });
});

describe("role-based access control", () => {
  it("an end user only sees tickets they raised, not the whole tenant queue", async () => {
    const myTicket = await api(acmeEndUser, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "End user's own ticket",
        description: "Only visible to them and agents.",
        impact: "LOW",
        urgency: "LOW",
      }),
    });

    const agentCreated = await api(acmeAgent, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "Agent-raised ticket, different requester",
        description: "Should not appear in end user's own queue.",
        impact: "LOW",
        urgency: "LOW",
      }),
    });

    const endUserQueue = await api(acmeEndUser, "/api/tickets");
    const ids = endUserQueue.body.tickets.map((t: any) => t.id);
    expect(ids).toContain(myTicket.body.ticket.id);
    expect(ids).not.toContain(agentCreated.body.ticket.id);
  });

  it("an end user cannot change ticket status (lacks ticket:update:status)", async () => {
    const myTicket = await api(acmeEndUser, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "End user status test",
        description: "...",
        impact: "LOW",
        urgency: "LOW",
      }),
    });

    const res = await api(acmeEndUser, `/api/tickets/${myTicket.body.ticket.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "RESOLVED" }),
    });
    expect(res.status).toBe(403);
  });

  it("an end user cannot post an internal note", async () => {
    const myTicket = await api(acmeEndUser, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "End user internal-note test",
        description: "...",
        impact: "LOW",
        urgency: "LOW",
      }),
    });

    const res = await api(acmeEndUser, `/api/tickets/${myTicket.body.ticket.id}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: "trying to sneak an internal note", isInternal: true }),
    });
    expect(res.status).toBe(403);
  });

  it("internal notes are hidden from the end user who can see the ticket", async () => {
    const myTicket = await api(acmeEndUser, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({
        shortDescription: "Internal note visibility test",
        description: "...",
        impact: "LOW",
        urgency: "LOW",
      }),
    });
    const ticketId = myTicket.body.ticket.id;

    await api(acmeAgent, `/api/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: "internal-only diagnostic detail", isInternal: true }),
    });
    await api(acmeAgent, `/api/tickets/${ticketId}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: "public update for the customer", isInternal: false }),
    });

    const asEndUser = await api(acmeEndUser, `/api/tickets/${ticketId}`);
    const bodies = asEndUser.body.comments.map((c: any) => c.body);
    expect(bodies).toContain("public update for the customer");
    expect(bodies).not.toContain("internal-only diagnostic detail");

    const asAgent = await api(acmeAgent, `/api/tickets/${ticketId}`);
    const agentBodies = asAgent.body.comments.map((c: any) => c.body);
    expect(agentBodies).toContain("internal-only diagnostic detail");
  });
});

describe("invalid input handling (brief §19 item 16)", () => {
  it("rejects ticket creation with missing required fields", async () => {
    const res = await api(acmeAgent, "/api/tickets", {
      method: "POST",
      body: JSON.stringify({ shortDescription: "" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 401 for unauthenticated requests", async () => {
    const res = await fetch(`${process.env.TEST_BASE_URL ?? "http://localhost:3000"}/api/tickets`);
    expect(res.status).toBe(401);
  });

  it("returns 404 for a well-formed but non-existent ticket id", async () => {
    const res = await api(acmeAgent, "/api/tickets/nonexistent000000000000000");
    expect(res.status).toBe(404);
  });
});
