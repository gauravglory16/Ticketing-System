import { auth } from "@/auth";
import { NextResponse } from "next/server";

// Every API route calls this first. It is the single place that re-derives
// "who is asking" from the server-verified session rather than trusting
// anything the client sent in the request body — tenantId in particular
// must never be read from the request, only from the session, or tenant
// isolation can be bypassed by an edited payload.
export async function requireSession() {
  const session = await auth();
  if (!session?.user) {
    return { session: null, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { session, response: null };
}
