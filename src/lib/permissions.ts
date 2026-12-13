// Role -> permission mapping for the Phase 1-3 vertical slice.
// Custom roles (CustomRole.permissions, a JSON array of these same keys)
// are unioned with the system role's fixed grants at auth time — that
// union logic lives in auth.ts; this file is the source of truth for what
// each fixed SystemRole is allowed to do out of the box.

export type SystemRole =
  | "PLATFORM_SUPER_ADMIN"
  | "TENANT_ADMIN"
  | "SERVICE_DESK_MANAGER"
  | "SERVICE_DESK_AGENT"
  | "L2_SUPPORT_ENGINEER"
  | "L3_SPECIALIST"
  | "CHANGE_MANAGER"
  | "PROBLEM_MANAGER"
  | "ASSET_MANAGER"
  | "APPROVER"
  | "END_USER"
  | "READ_ONLY_AUDITOR";

export type Permission =
  | "ticket:read:own" // can see tickets they raised
  | "ticket:read:all" // can see every ticket in the tenant
  | "ticket:create"
  | "ticket:comment:public"
  | "ticket:comment:internal"
  | "ticket:assign"
  | "ticket:update:status"
  | "ticket:update:priority"
  | "ticket:resolve"
  | "org:manage_users"
  | "org:manage_settings"
  | "org:view_all_tenants"; // platform super admin only

const AGENT_BASE: Permission[] = [
  "ticket:read:all",
  "ticket:create",
  "ticket:comment:public",
  "ticket:comment:internal",
  "ticket:assign",
  "ticket:update:status",
  "ticket:update:priority",
  "ticket:resolve",
];

export const ROLE_PERMISSIONS: Record<SystemRole, Permission[]> = {
  PLATFORM_SUPER_ADMIN: [...AGENT_BASE, "org:manage_users", "org:manage_settings", "org:view_all_tenants"],
  TENANT_ADMIN: [...AGENT_BASE, "org:manage_users", "org:manage_settings"],
  SERVICE_DESK_MANAGER: [...AGENT_BASE, "org:manage_users"],
  SERVICE_DESK_AGENT: AGENT_BASE,
  L2_SUPPORT_ENGINEER: AGENT_BASE,
  L3_SPECIALIST: AGENT_BASE,
  CHANGE_MANAGER: ["ticket:read:all", "ticket:comment:public", "ticket:comment:internal"],
  PROBLEM_MANAGER: ["ticket:read:all", "ticket:comment:public", "ticket:comment:internal"],
  ASSET_MANAGER: ["ticket:read:all", "ticket:comment:public"],
  APPROVER: ["ticket:read:own", "ticket:comment:public"],
  END_USER: ["ticket:read:own", "ticket:create", "ticket:comment:public"],
  READ_ONLY_AUDITOR: ["ticket:read:all"],
};

export function hasPermission(role: SystemRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

// True for any role that acts as "staff" (sees the full queue) rather
// than a self-service end user who only sees their own tickets.
export function isAgentLike(role: SystemRole): boolean {
  return hasPermission(role, "ticket:read:all");
}

// Only an admin may hand out the admin role; managers can manage everyone below that.
export function canAssignRole(actor: SystemRole, target: string): boolean {
  if (target === "TENANT_ADMIN") return actor === "TENANT_ADMIN" || actor === "PLATFORM_SUPER_ADMIN";
  return true;
}
