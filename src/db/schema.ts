// ITSM Visor — Phase 1-3 schema (Drizzle ORM / PostgreSQL)
//
// Covers: tenants, users/roles/auth, departments, assignment groups,
// incidents + comments + history, categories, and a configurable
// impact/urgency priority matrix.
//
// Deferred to later phases (see README "What's deferred"): service
// requests/catalogue, SLA execution records, problems, changes,
// knowledge base, assets/CMDB, automation rules, notifications.

import {
  pgTable,
  pgEnum,
  text,
  timestamp,
  boolean,
  integer,
  jsonb,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";

const id = () => text("id").primaryKey().$defaultFn(() => createId());

// ---------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------

export const systemRoleEnum = pgEnum("system_role", [
  "PLATFORM_SUPER_ADMIN",
  "TENANT_ADMIN",
  "SERVICE_DESK_MANAGER",
  "SERVICE_DESK_AGENT",
  "L2_SUPPORT_ENGINEER",
  "L3_SPECIALIST",
  "CHANGE_MANAGER",
  "PROBLEM_MANAGER",
  "ASSET_MANAGER",
  "APPROVER",
  "END_USER",
  "READ_ONLY_AUDITOR",
]);

export const impactLevelEnum = pgEnum("impact_level", ["LOW", "MEDIUM", "HIGH"]);
export const urgencyLevelEnum = pgEnum("urgency_level", ["LOW", "MEDIUM", "HIGH"]);
export const priorityEnum = pgEnum("priority", [
  "P1_CRITICAL",
  "P2_HIGH",
  "P3_MEDIUM",
  "P4_LOW",
  "P5_INFORMATIONAL",
]);

export const ticketStatusEnum = pgEnum("ticket_status", [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING",
  "WAITING_FOR_CUSTOMER",
  "RESOLVED",
  "CLOSED",
]);

export const ticketSourceEnum = pgEnum("ticket_source", [
  "PORTAL",
  "EMAIL",
  "PHONE",
  "MONITORING",
  "AGENT",
]);

// ---------------------------------------------------------------------
// Tenancy
// ---------------------------------------------------------------------

export const tenants = pgTable("tenants", {
  id: id(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------
// Users / departments / assignment groups
// ---------------------------------------------------------------------

export const users = pgTable(
  "users",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    name: text("name").notNull(),
    systemRole: systemRoleEnum("system_role").notNull(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- forward reference to a table declared later in this file; Drizzle requires `any` here to break the circular type dependency (users <-> departments).
    departmentId: text("department_id").references((): any => departments.id),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (t) => [
    // A user's email is unique within their own tenant, not globally —
    // two different client organisations may each have an "it@" address.
    uniqueIndex("users_tenant_email_idx").on(t.tenantId, t.email),
  ]
);

export const departments = pgTable(
  "departments",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    location: text("location"),
  },
  (t) => [uniqueIndex("departments_tenant_name_idx").on(t.tenantId, t.name)]
);

export const assignmentGroups = pgTable(
  "assignment_groups",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(), // Service Desk, Infrastructure, Networking, Microsoft 365, Cybersecurity, Applications, End User Computing
  },
  (t) => [uniqueIndex("assignment_groups_tenant_name_idx").on(t.tenantId, t.name)]
);

export const assignmentGroupMembers = pgTable(
  "assignment_group_members",
  {
    groupId: text("group_id").notNull().references(() => assignmentGroups.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [uniqueIndex("agm_group_user_idx").on(t.groupId, t.userId)]
);

// ---------------------------------------------------------------------
// Categories + configurable priority matrix
// ---------------------------------------------------------------------

export const categories = pgTable(
  "categories",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- self-reference (a category's parent is another category); same circular-type reason as above.
    parentId: text("parent_id").references((): any => categories.id),
  },
  (t) => [uniqueIndex("categories_tenant_name_parent_idx").on(t.tenantId, t.name, t.parentId)]
);

export const priorityMatrixEntries = pgTable(
  "priority_matrix_entries",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    impact: impactLevelEnum("impact").notNull(),
    urgency: urgencyLevelEnum("urgency").notNull(),
    priority: priorityEnum("priority").notNull(),
  },
  (t) => [uniqueIndex("pme_tenant_impact_urgency_idx").on(t.tenantId, t.impact, t.urgency)]
);

// ---------------------------------------------------------------------
// Incidents (Phase 3 vertical slice)
// ---------------------------------------------------------------------

export const tickets = pgTable(
  "tickets",
  {
    id: id(),
    tenantId: text("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
    number: text("number").notNull(), // e.g. INC-000001, unique per tenant
    type: text("type").notNull().default("INCIDENT"), // reserved for SERVICE_REQUEST in a later phase

    shortDescription: text("short_description").notNull(),
    description: text("description").notNull(),

    requesterId: text("requester_id").notNull().references(() => users.id),
    departmentId: text("department_id").references(() => departments.id),
    categoryId: text("category_id").references(() => categories.id),

    impact: impactLevelEnum("impact").notNull(),
    urgency: urgencyLevelEnum("urgency").notNull(),
    priority: priorityEnum("priority").notNull(),

    status: ticketStatusEnum("status").notNull().default("NEW"),

    assignmentGroupId: text("assignment_group_id").references(() => assignmentGroups.id),
    assigneeId: text("assignee_id").references(() => users.id),

    source: ticketSourceEnum("source").notNull().default("PORTAL"),

    resolutionCategory: text("resolution_category"),
    resolutionNotes: text("resolution_notes"),
    closureCode: text("closure_code"),

    reopenCount: integer("reopen_count").notNull().default(0),

    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    respondedAt: timestamp("responded_at"),
    // SLA targets, computed from priority when the ticket is created (see lib/sla.ts).
    responseDueAt: timestamp("response_due_at"),
    resolutionDueAt: timestamp("resolution_due_at"),
    resolvedAt: timestamp("resolved_at"),
    closedAt: timestamp("closed_at"),
  },
  (t) => [
    uniqueIndex("tickets_tenant_number_idx").on(t.tenantId, t.number),
    index("tickets_tenant_status_idx").on(t.tenantId, t.status),
    index("tickets_tenant_assignee_idx").on(t.tenantId, t.assigneeId),
  ]
);

export const ticketComments = pgTable("ticket_comments", {
  id: id(),
  ticketId: text("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  authorId: text("author_id").notNull().references(() => users.id),
  body: text("body").notNull(),
  isInternal: boolean("is_internal").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// Immutable, timestamped audit trail of field-level changes on a ticket.
export const ticketHistory = pgTable("ticket_history", {
  id: id(),
  ticketId: text("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  actorId: text("actor_id").notNull().references(() => users.id),
  field: text("field").notNull(), // e.g. "status", "assignee", "priority"
  oldValue: text("old_value"),
  newValue: text("new_value"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------
// Platform-wide audit log (auth, admin actions) — minimal for Phase 1-3
// ---------------------------------------------------------------------

export const auditEvents = pgTable("audit_events", {
  id: id(),
  tenantId: text("tenant_id").references(() => tenants.id),
  actorId: text("actor_id").references(() => users.id),
  action: text("action").notNull(), // e.g. "auth.login", "auth.login_failed", "ticket.create"
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

// ---------------------------------------------------------------------
// Relations (for Drizzle's relational query API)
// ---------------------------------------------------------------------

export const tenantsRelations = relations(tenants, ({ many }) => ({
  users: many(users),
  departments: many(departments),
  tickets: many(tickets),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  tenant: one(tenants, { fields: [users.tenantId], references: [tenants.id] }),
  department: one(departments, { fields: [users.departmentId], references: [departments.id] }),
  requestedTickets: many(tickets, { relationName: "requester" }),
  assignedTickets: many(tickets, { relationName: "assignee" }),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  tenant: one(tenants, { fields: [tickets.tenantId], references: [tenants.id] }),
  requester: one(users, { fields: [tickets.requesterId], references: [users.id], relationName: "requester" }),
  assignee: one(users, { fields: [tickets.assigneeId], references: [users.id], relationName: "assignee" }),
  department: one(departments, { fields: [tickets.departmentId], references: [departments.id] }),
  category: one(categories, { fields: [tickets.categoryId], references: [categories.id] }),
  assignmentGroup: one(assignmentGroups, { fields: [tickets.assignmentGroupId], references: [assignmentGroups.id] }),
  comments: many(ticketComments),
  history: many(ticketHistory),
}));

export const ticketCommentsRelations = relations(ticketComments, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketComments.ticketId], references: [tickets.id] }),
  author: one(users, { fields: [ticketComments.authorId], references: [users.id] }),
}));

export const ticketHistoryRelations = relations(ticketHistory, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketHistory.ticketId], references: [tickets.id] }),
  actor: one(users, { fields: [ticketHistory.actorId], references: [users.id] }),
}));
