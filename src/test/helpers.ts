// Minimal cookie-jar login helper for black-box integration testing — these
// tests talk to the real running app over HTTP exactly as a browser would,
// not to internal functions, so they prove the whole stack (route, auth,
// permission checks, DB query) actually works together.

const BASE_URL = process.env.TEST_BASE_URL ?? "http://localhost:3000";

export type Session = { cookie: string; userId: string; tenantId: string };

function extractCookie(setCookieHeaders: string[]): string {
  return setCookieHeaders.map((c) => c.split(";")[0]).join("; ");
}

export async function loginAs(tenantSlug: string, email: string, password: string): Promise<Session> {
  const csrfRes = await fetch(`${BASE_URL}/api/auth/csrf`);
  const csrfCookies = csrfRes.headers.getSetCookie?.() ?? [];
  const { csrfToken } = await csrfRes.json();

  const loginRes = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: extractCookie(csrfCookies),
    },
    body: new URLSearchParams({ tenantSlug, email, password, csrfToken, json: "true" }),
    redirect: "manual",
  });

  const loginCookies = loginRes.headers.getSetCookie?.() ?? [];
  const allCookies = extractCookie([...csrfCookies, ...loginCookies]);

  if (loginRes.status !== 302 && loginRes.status !== 200) {
    throw new Error(`Login failed for ${email}@${tenantSlug}: HTTP ${loginRes.status}`);
  }

  const sessionRes = await fetch(`${BASE_URL}/api/auth/session`, {
    headers: { Cookie: allCookies },
  });
  const session = await sessionRes.json();
  if (!session?.user) {
    throw new Error(`Login did not produce a session for ${email}@${tenantSlug}`);
  }

  return { cookie: allCookies, userId: session.user.id, tenantId: session.user.tenantId };
}

export async function api(session: Session, path: string, init: RequestInit = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Cookie: session.cookie,
      ...(init.headers ?? {}),
    },
  });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}
