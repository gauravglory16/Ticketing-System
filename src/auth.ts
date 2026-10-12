import NextAuth, { type User } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { db } from "@/db/client";
import { users, tenants, auditEvents } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import type { SystemRole } from "@/lib/permissions";

// Session carries tenantId + systemRole so every API route can enforce
// tenant isolation and RBAC without a second DB round trip just to find
// out who's asking. Tenant isolation itself is still re-checked against
// the database on every query (see src/lib/tenant-scope.ts) — the session
// is a claim, not a trust boundary on its own.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      tenantId: string;
      tenantSlug: string;
      systemRole: SystemRole;
      name: string;
      email: string;
    };
  }
}

// What `authorize()` below actually returns, beyond the base NextAuth
// `User` shape — used in the jwt/session callbacks instead of `any` so a
// typo in a field name is still caught at compile time.
interface AppUser extends User {
  tenantId: string;
  tenantSlug: string;
  systemRole: SystemRole;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  // Required for a self-hosted deployment without a recognized front-end
  // platform (Vercel, etc.) telling NextAuth which host to trust. This app
  // is designed to run behind your own reverse proxy / TLS termination
  // (see DEPLOYMENT.md), so the proxy is the actual trust boundary, not
  // this flag — make sure nothing other than that proxy can reach the
  // Node process directly.
  trustHost: true,
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      credentials: {
        tenantSlug: { label: "Organisation", type: "text" },
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const tenantSlug = String(credentials?.tenantSlug ?? "").trim().toLowerCase();
        const email = String(credentials?.email ?? "").trim().toLowerCase();
        const password = String(credentials?.password ?? "");
        if (!tenantSlug || !email || !password) return null;

        const [tenant] = await db.select().from(tenants).where(eq(tenants.slug, tenantSlug)).limit(1);
        if (!tenant || !tenant.isActive) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(and(eq(users.tenantId, tenant.id), eq(users.email, email)))
          .limit(1);

        if (!user || !user.isActive) {
          await db.insert(auditEvents).values({
            tenantId: tenant.id,
            action: "auth.login_failed",
            metadata: { email, reason: !user ? "no_such_user" : "inactive_user" },
          });
          return null;
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
          await db.insert(auditEvents).values({
            tenantId: tenant.id,
            actorId: user.id,
            action: "auth.login_failed",
            metadata: { email, reason: "bad_password" },
          });
          return null;
        }

        await db.insert(auditEvents).values({
          tenantId: tenant.id,
          actorId: user.id,
          action: "auth.login",
        });

        const appUser: AppUser = {
          id: user.id,
          tenantId: tenant.id,
          tenantSlug: tenant.slug,
          systemRole: user.systemRole,
          name: user.name,
          email: user.email,
        };
        return appUser;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const appUser = user as AppUser;
        token.id = appUser.id;
        token.tenantId = appUser.tenantId;
        token.tenantSlug = appUser.tenantSlug;
        token.systemRole = appUser.systemRole;
        token.name = appUser.name;
        token.email = appUser.email;
      }
      return token;
    },
    async session({ session, token }) {
      const user = {
        id: token.id as string,
        tenantId: token.tenantId as string,
        tenantSlug: token.tenantSlug as string,
        systemRole: token.systemRole as SystemRole,
        name: token.name as string,
        email: token.email as string,
      };
      // Known next-auth v5 beta issue: the `session` callback's `session`
      // parameter is typed against an internal Session definition that
      // doesn't fully unify with the `declare module "next-auth"`
      // augmentation above, even via a double cast through `unknown`. The
      // shape actually assigned here is correct and is what every other
      // part of the app reads via `Session["user"]` (see api-auth.ts) —
      // confirmed against the real running app by src/test/integration.test.ts.
      // @ts-expect-error — see comment above; next-auth v5 beta type-merging gap, not a real type mismatch.
      session.user = user;
      return session;
    },
  },
});
