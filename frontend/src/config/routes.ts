// config/routes.ts
import { PermissionKey } from "@/lib/permissions";

export interface RouteConfig {
  path: string;
  permissions?: {
    anyPermissions?: PermissionKey[];
    allPermissions?: PermissionKey[];
    onlyPermissions?: PermissionKey[];
  };
}

export const routePermissions: RouteConfig[] = [
  {
    path: "/dashboard",
    permissions: {
      anyPermissions: ["DASHBOARD:VIEW"],
    },
  },
  {
    path: "/feedbacks",
    permissions: {
      anyPermissions: ["FEEDBACK:READ"],
    },
  },
  {
    path: "/my-complaints",
    permissions: {
      anyPermissions: ["COMPLAINT:READ_OWN"],
    },
  },
  {
    path: "/compliants",
    permissions: {
      anyPermissions: ["COMPLAINT:READ_ALL"],
    },
  },
  {
    path: "/basedata",
    permissions: {
      allPermissions: [
        "SECTOR:READ",
        "SECTOR:UPDATE",
        "COMPLAINT_CATEGORIES:READ",
        "COMPLAINT_CATEGORIES:UPDATE",
      ],
    },
  },
  {
    path: "/survey-admin/results",
    permissions: {
      anyPermissions: ["SURVEY:VIEW_RESULTS"],
    },
  },
  {
    path: "/survey-admin/poster",
    permissions: {
      anyPermissions: ["SURVEY:MANAGE"],
    },
  },
  {
    path: "/survey-admin",
    permissions: {
      anyPermissions: ["SURVEY:MANAGE", "SURVEY:VIEW_RESULTS"],
    },
  },
  {
    path: "/users/list",
    permissions: {
      allPermissions: ["USERS:READ"],
    },
  },
  {
    path: "/users/roles",
    permissions: {
      allPermissions: ["ROLES:READ"],
    },
  },
  {
    path: "/users/permissions",
    permissions: {
      allPermissions: ["PERMISSIONS:READ"],
    },
  },
];

// Helper to get permissions for a path (strips locale prefix, supports nested routes)
export function getPermissionsForPath(path: string) {
  const normalized = path.replace(/^\/(en|am)(?=\/|$)/, "") || "/";
  const route = routePermissions.find(
    (r) => normalized === r.path || normalized.startsWith(`${r.path}/`),
  );
  return route?.permissions;
}
