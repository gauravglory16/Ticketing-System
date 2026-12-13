// Development seed data — clearly demonstration records, not real users.
// Run with: npm run db:seed
import "dotenv/config";
import bcrypt from "bcryptjs";
import { db, pool } from "./client";
import {
  tenants,
  users,
  departments,
  assignmentGroups,
  assignmentGroupMembers,
  categories,
  priorityMatrixEntries,
  tickets,
} from "./schema";
import { DEFAULT_PRIORITY_MATRIX } from "@/lib/priority";
import { slaDueDates } from "@/lib/sla";

const DEMO_PASSWORD = "Demo!2026"; // seeded demo accounts only — never used for real credentials

async function seedTenant(opts: { name: string; slug: string }) {
  const [tenant] = await db.insert(tenants).values({ name: opts.name, slug: opts.slug }).returning();

  const [svcDesk, infra, network] = await db
    .insert(assignmentGroups)
    .values([
      { tenantId: tenant.id, name: "Service Desk" },
      { tenantId: tenant.id, name: "Infrastructure" },
      { tenantId: tenant.id, name: "Networking" },
    ])
    .returning();

  const [dept] = await db
    .insert(departments)
    .values([{ tenantId: tenant.id, name: "Operations", location: "Head Office" }])
    .returning();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const [admin, manager, agent, endUser] = await db
    .insert(users)
    .values([
      {
        tenantId: tenant.id,
        email: "admin@example.com",
        passwordHash,
        name: `${opts.name} Admin`,
        systemRole: "TENANT_ADMIN",
      },
      {
        tenantId: tenant.id,
        email: "manager@example.com",
        passwordHash,
        name: "Service Desk Manager",
        systemRole: "SERVICE_DESK_MANAGER",
      },
      {
        tenantId: tenant.id,
        email: "agent@example.com",
        passwordHash,
        name: "Level 1 Agent",
        systemRole: "SERVICE_DESK_AGENT",
        departmentId: dept.id,
      },
      {
        tenantId: tenant.id,
        email: "user@example.com",
        passwordHash,
        name: "End User",
        systemRole: "END_USER",
        departmentId: dept.id,
      },
    ])
    .returning();

  await db.insert(assignmentGroupMembers).values([
    { groupId: svcDesk.id, userId: agent.id },
    { groupId: svcDesk.id, userId: manager.id },
  ]);

  const [hardwareCat, networkCat] = await db
    .insert(categories)
    .values([
      { tenantId: tenant.id, name: "Hardware" },
      { tenantId: tenant.id, name: "Network / VPN" },
    ])
    .returning();

  // Seed the configurable impact x urgency -> priority matrix from the
  // documented default (§6 of the brief). Tenant admins can override any
  // cell later via the admin API without a code change.
  for (const impact of ["LOW", "MEDIUM", "HIGH"] as const) {
    for (const urgency of ["LOW", "MEDIUM", "HIGH"] as const) {
      await db.insert(priorityMatrixEntries).values({
        tenantId: tenant.id,
        impact,
        urgency,
        priority: DEFAULT_PRIORITY_MATRIX[impact][urgency],
      });
    }
  }

  // One seeded demonstration ticket so the queue isn't empty on first login.
  // A small spread of demonstration tickets so dashboards and queue views have
  // something to show. All are clearly labelled [DEMO] and safe to delete.
  const demo: Array<{
    n: number; title: string; impact: "LOW" | "MEDIUM" | "HIGH"; urgency: "LOW" | "MEDIUM" | "HIGH";
    status: "NEW" | "ASSIGNED" | "IN_PROGRESS" | "WAITING_FOR_CUSTOMER" | "RESOLVED"; ageMin: number; assign?: boolean;
    cat: typeof networkCat; source: "PORTAL" | "EMAIL" | "PHONE";
  }> = [
    { n: 1, title: "[DEMO] Laptop won't connect to office Wi-Fi", impact: "MEDIUM", urgency: "MEDIUM", status: "NEW", ageMin: 30, cat: networkCat, source: "PORTAL" },
    { n: 2, title: "[DEMO] Server room temperature alarm", impact: "HIGH", urgency: "HIGH", status: "NEW", ageMin: 120, cat: hardwareCat, source: "PHONE" },
    { n: 3, title: "[DEMO] VPN drops every 20 minutes", impact: "HIGH", urgency: "MEDIUM", status: "IN_PROGRESS", ageMin: 400, assign: true, cat: networkCat, source: "EMAIL" },
    { n: 4, title: "[DEMO] Reception printer offline", impact: "LOW", urgency: "LOW", status: "WAITING_FOR_CUSTOMER", ageMin: 2900, assign: true, cat: hardwareCat, source: "EMAIL" },
    { n: 5, title: "[DEMO] New starter needs laptop", impact: "LOW", urgency: "MEDIUM", status: "ASSIGNED", ageMin: 1500, assign: true, cat: hardwareCat, source: "PORTAL" },
  ];
  for (const d of demo) {
    const priority = DEFAULT_PRIORITY_MATRIX[d.impact][d.urgency];
    const created = new Date(Date.now() - d.ageMin * 60_000);
    await db.insert(tickets).values({
      tenantId: tenant.id,
      number: `INC-${String(d.n).padStart(6, "0")}`,
      shortDescription: d.title,
      description: "Seeded demonstration ticket — safe to resolve/close/delete.",
      requesterId: endUser.id,
      departmentId: dept.id,
      categoryId: d.cat.id,
      impact: d.impact,
      urgency: d.urgency,
      priority,
      status: d.status,
      assigneeId: d.assign ? agent.id : null,
      assignmentGroupId: svcDesk.id,
      source: d.source,
      createdAt: created,
      ...slaDueDates(priority, created),
    });
  }

  return { tenant, admin, manager, agent, endUser, svcDesk, infra, network, dept, hardwareCat, networkCat };
}

async function main() {
  console.log("Seeding demonstration data...");

  await seedTenant({ name: "Acme Pty Ltd", slug: "acme" });
  await seedTenant({ name: "Bluewave Logistics", slug: "bluewave" });

  console.log("\nSeed complete. Demo logins (all tenants use the same demo password):");
  console.log(`  Password for every seeded account: ${DEMO_PASSWORD}\n`);
  console.log("  Tenant: acme       | admin@example.com / manager@example.com / agent@example.com / user@example.com");
  console.log("  Tenant: bluewave   | admin@example.com / manager@example.com / agent@example.com / user@example.com");
  console.log("\nThese two tenants are fully isolated from each other — used by the automated tenant-isolation tests.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await pool.end();
  });
