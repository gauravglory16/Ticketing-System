import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/db/client";
import { tenants, users, tickets, ticketComments, ticketHistory, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { createTicket } from "@/lib/create-ticket";

// Email-to-ticket webhook. Point your mail provider's inbound-parse feature
// (Postmark, Mailgun, SendGrid, Amazon SES + Lambda, or a small IMAP poller)
// at this endpoint for itsupport@yourdomain.
//
// Security: requires the shared secret in INBOUND_EMAIL_SECRET, sent as
// `x-inbound-secret`. Without the env var set the endpoint is disabled.
// Unknown senders are NOT auto-created as users — the message is rejected and
// logged — so strangers cannot inject tickets into a tenant.
const schema = z.object({
  tenantSlug: z.string().min(1),
  from: z.string().min(3),
  subject: z.string().max(300).default("(no subject)"),
  text: z.string().max(20000).default(""),
});

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(req: NextRequest) {
  const secret = process.env.INBOUND_EMAIL_SECRET;
  if (!secret) return NextResponse.json({ error: "Inbound email is not enabled" }, { status: 503 });
  if (!safeEqual(req.headers.get("x-inbound-secret") ?? "", secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  const { tenantSlug, subject, text } = parsed.data;
  const address = (parsed.data.from.match(/<([^>]+)>/)?.[1] ?? parsed.data.from).trim().toLowerCase();

  const [tenant] = await db.select().from(tenants).where(eq(tenants.slug, tenantSlug.toLowerCase())).limit(1);
  if (!tenant || !tenant.isActive) return NextResponse.json({ error: "Unknown tenant" }, { status: 404 });

  const [sender] = await db.select().from(users).where(and(eq(users.tenantId, tenant.id), eq(users.email, address))).limit(1);
  if (!sender || !sender.isActive) {
    await db.insert(auditEvents).values({ tenantId: tenant.id, action: "email.rejected_unknown_sender", metadata: { from: address, subject } });
    return NextResponse.json({ status: "rejected_unknown_sender" }, { status: 202 });
  }

  // A reply to an existing ticket carries its number in the subject.
  const ref = subject.match(/INC-\d{6}/)?.[0];
  if (ref) {
    const [existing] = await db.select().from(tickets).where(and(eq(tickets.tenantId, tenant.id), eq(tickets.number, ref))).limit(1);
    if (existing && existing.requesterId === sender.id) {
      await db.insert(ticketComments).values({ ticketId: existing.id, authorId: sender.id, body: text || "(empty reply)", isInternal: false });
      if (existing.status === "WAITING_FOR_CUSTOMER") {
        await db.update(tickets).set({ status: "IN_PROGRESS", updatedAt: new Date() }).where(eq(tickets.id, existing.id));
        await db.insert(ticketHistory).values({ ticketId: existing.id, actorId: sender.id, field: "status", oldValue: "WAITING_FOR_CUSTOMER", newValue: "IN_PROGRESS" });
      }
      return NextResponse.json({ status: "comment_added", number: existing.number }, { status: 201 });
    }
  }

  const ticket = await createTicket({
    tenantId: tenant.id, requesterId: sender.id, actorId: sender.id,
    shortDescription: subject.slice(0, 200) || "(no subject)", description: text || "(empty message)",
    impact: "MEDIUM", urgency: "MEDIUM", source: "EMAIL",
  });
  return NextResponse.json({ status: "ticket_created", number: ticket.number }, { status: 201 });
}
