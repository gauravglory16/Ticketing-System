// Black-box tests for dashboard, SLA dates, user administration and
// email-to-ticket, against the real running app and database.
/* eslint-disable @typescript-eslint/no-explicit-any -- dynamic JSON response bodies from real HTTP calls */
import "dotenv/config";
import { describe, it, expect, beforeAll } from "vitest";
import { loginAs, api, type Session } from "./helpers";

const PW = "Demo!2026";
const BASE = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const SECRET = process.env.INBOUND_EMAIL_SECRET ?? "";
let manager: Session, agent: Session, endUser: Session, bwManager: Session;

beforeAll(async () => {
  manager = await loginAs("acme", "manager@example.com", PW);
  agent = await loginAs("acme", "agent@example.com", PW);
  endUser = await loginAs("acme", "user@example.com", PW);
  bwManager = await loginAs("bluewave", "manager@example.com", PW);
});

const post = (body: object, headers: Record<string, string> = {}) =>
  fetch(`${BASE}/api/inbound/email`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });

describe("SLA due dates", () => {
  it("sets response and resolution targets from the calculated priority", async () => {
    const res = await api(endUser, "/api/tickets", { method: "POST", body: JSON.stringify({ shortDescription: "SLA check P1", description: "x", impact: "HIGH", urgency: "HIGH" }) });
    const { ticket } = res.body;
    expect(ticket.priority).toBe("P1_CRITICAL");
    const created = new Date(ticket.createdAt).getTime();
    expect(Math.round((new Date(ticket.responseDueAt).getTime() - created) / 60000)).toBe(15);
    expect(Math.round((new Date(ticket.resolutionDueAt).getTime() - created) / 60000)).toBe(240);
  });
});

describe("dashboard", () => {
  it("returns consistent figures for agents", async () => {
    const res = await api(agent, "/api/dashboard");
    expect(res.status).toBe(200);
    const d = res.body;
    const sum = Object.values(d.byStatus as Record<string, number>).reduce((a, b) => a + b, 0);
    expect(sum).toBe(d.total);
    expect(d.trend).toHaveLength(14);
    expect(d.critical).toBeGreaterThanOrEqual(1);
  });
  it("is forbidden to end users and unauthenticated callers", async () => {
    expect((await api(endUser, "/api/dashboard")).status).toBe(403);
    expect((await fetch(`${BASE}/api/dashboard`)).status).toBe(401);
  });
  it("never counts another tenant's tickets", async () => {
    const before = (await api(bwManager, "/api/dashboard")).body;
    await api(endUser, "/api/tickets", { method: "POST", body: JSON.stringify({ shortDescription: "acme only", description: "x", impact: "LOW", urgency: "LOW" }) });
    const after = (await api(bwManager, "/api/dashboard")).body;
    expect(after.total).toBe(before.total);
  });
});

describe("user administration", () => {
  const email = `new.agent.${Date.now()}@example.com`;
  let newId = "";
  it("lets a manager create a user who can then sign in", async () => {
    const res = await api(manager, "/api/users", { method: "POST", body: JSON.stringify({ name: "New Agent", email, password: "a-long-password-1", systemRole: "SERVICE_DESK_AGENT" }) });
    expect(res.status).toBe(201);
    newId = res.body.user.id;
    const s = await loginAs("acme", email, "a-long-password-1");
    expect(s.userId).toBe(newId);
  });
  it("rejects duplicates, weak passwords and bad input", async () => {
    const dup = await api(manager, "/api/users", { method: "POST", body: JSON.stringify({ name: "Dup", email, password: "a-long-password-1", systemRole: "END_USER" }) });
    expect(dup.status).toBe(409);
    const weak = await api(manager, "/api/users", { method: "POST", body: JSON.stringify({ name: "Weak", email: "w@example.com", password: "short", systemRole: "END_USER" }) });
    expect(weak.status).toBe(400);
  });
  it("blocks non-managers and privilege escalation", async () => {
    expect((await api(endUser, "/api/users")).status).toBe(403);
    expect((await api(agent, "/api/users", { method: "POST", body: "{}" })).status).toBe(403);
    const esc = await api(manager, "/api/users", { method: "POST", body: JSON.stringify({ name: "Boss", email: `boss.${Date.now()}@example.com`, password: "a-long-password-1", systemRole: "TENANT_ADMIN" }) });
    expect(esc.status).toBe(403);
  });
  it("deactivation blocks sign-in; reactivation restores it", async () => {
    expect((await api(manager, `/api/users/${newId}`, { method: "PATCH", body: JSON.stringify({ isActive: false }) })).status).toBe(200);
    await expect(loginAs("acme", email, "a-long-password-1")).rejects.toThrow();
    await api(manager, `/api/users/${newId}`, { method: "PATCH", body: JSON.stringify({ isActive: true }) });
    await expect(loginAs("acme", email, "a-long-password-1")).resolves.toBeTruthy();
  });
  it("cannot deactivate yourself or touch another tenant's users", async () => {
    expect((await api(manager, `/api/users/${manager.userId}`, { method: "PATCH", body: JSON.stringify({ isActive: false }) })).status).toBe(409);
    expect((await api(bwManager, `/api/users/${newId}`, { method: "PATCH", body: JSON.stringify({ isActive: false }) })).status).toBe(404);
  });
});

describe("email to ticket", () => {
  let number = "";
  it("is protected by the shared secret", async () => {
    expect(SECRET.length).toBeGreaterThan(10);
    expect((await post({ tenantSlug: "acme", from: "user@example.com", subject: "x", text: "x" })).status).toBe(401);
    expect((await post({ tenantSlug: "acme", from: "user@example.com", subject: "x", text: "x" }, { "x-inbound-secret": "wrong" })).status).toBe(401);
  });
  it("rejects unknown senders without creating anything", async () => {
    const r = await post({ tenantSlug: "acme", from: "stranger@evil.test", subject: "hi", text: "x" }, { "x-inbound-secret": SECRET });
    expect(r.status).toBe(202);
    expect((await r.json()).status).toBe("rejected_unknown_sender");
  });
  it("creates an EMAIL ticket from a known sender (display-name format accepted)", async () => {
    const r = await post({ tenantSlug: "acme", from: "Demo User <user@example.com>", subject: "Printer jammed", text: "Level 2 printer is jammed." }, { "x-inbound-secret": SECRET });
    expect(r.status).toBe(201);
    const j = await r.json();
    expect(j.status).toBe("ticket_created");
    number = j.number;
    const list = (await api(agent, "/api/tickets")).body;
    const t = list.tickets.find((x: any) => x.number === number);
    expect(t.source).toBe("EMAIL");
    expect(t.shortDescription).toBe("Printer jammed");
  });
  it("treats a reply quoting the ticket number as a comment, not a new ticket", async () => {
    const before = ((await api(agent, "/api/tickets")).body).tickets.length;
    const r = await post({ tenantSlug: "acme", from: "user@example.com", subject: `Re: [${number}] Printer jammed`, text: "Still jammed." }, { "x-inbound-secret": SECRET });
    expect((await r.json()).status).toBe("comment_added");
    const list = ((await api(agent, "/api/tickets")).body).tickets;
    expect(list.length).toBe(before);
  });
  it("404s for an unknown tenant", async () => {
    expect((await post({ tenantSlug: "nope", from: "user@example.com", subject: "x", text: "x" }, { "x-inbound-secret": SECRET })).status).toBe(404);
  });
});
