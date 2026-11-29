import { baseApi } from "../baseApi";

export const auditCategories = ["security", "administrative", "data", "exports"] as const;
export const auditStatuses = ["success", "failed", "denied"] as const;
export const auditSeverities = ["information", "warning", "critical"] as const;
export const auditModules = ["accounts", "access", "surveys", "organization", "audit"] as const;
export const auditTargetTypes = ["user", "role", "permission", "form", "round", "department", "audit_log"] as const;
export const auditSources = ["admin_api", "unknown"] as const;
export const auditPageSizes = [10, 25, 50, 100];

type Category = (typeof auditCategories)[number];
type Status = (typeof auditStatuses)[number];
type Severity = (typeof auditSeverities)[number];
type Module = (typeof auditModules)[number];
export type AuditTargetType = (typeof auditTargetTypes)[number];
export type AuditValue = string | number | boolean | null;

export interface AuditDefinition {
  category: Category;
  module: Module;
  severity: Severity;
}

export interface AuditEvent extends AuditDefinition {
  event_id: string;
  action: string;
  actor_id: string;
  actor_name: string;
  actor_roles: string[] | null;
  actor_department_id: string | null;
  actor_department_name: string | null;
  target_type: AuditTargetType;
  target_id: string;
  target_name: string;
  status: Status;
  source: "admin_api" | null;
  request_id: string | null;
  created_at: string;
  resource_url?: string | null;
  details: {
    added?: string[];
    removed?: string[];
    previous_name?: string;
    description_changed?: boolean;
    changes?: { field: string; before: AuditValue; after: AuditValue }[];
    failure?: "forbidden" | "rejected" | "server_error";
    export_count?: number;
    export_scope?: "page" | "matching";
  };
}

export interface AuditFilters {
  q?: string;
  user?: string;
  actor?: string;
  from?: string;
  through?: string;
  action?: string;
  category?: string;
  module?: string;
  status?: string;
  severity?: string;
  department?: string;
  targetType?: string;
  targetId?: string;
  requestId?: string;
  source?: string;
}

export interface AuditQuery extends AuditFilters {
  page?: string;
  pageSize?: string;
  sort?: "newest" | "oldest";
}

export interface AuditListResult {
  data: AuditEvent[];
  metrics: Record<"total" | "today" | "security" | "failed", number>;
  definitions: Record<string, AuditDefinition>;
  totalPages: number;
  exportLimit: number;
}

export const adminAuditApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAdminAudit: builder.query<AuditListResult, AuditQuery>({
      query: (body) => ({ url: "/admin-audit/query", method: "POST", body }),
    }),
    getAdminAuditEvent: builder.query<AuditEvent, string>({
      query: (id) => `/admin-audit/${id}`,
      transformResponse: (response: { data: AuditEvent }) => response.data,
    }),
    exportAdminAudit: builder.mutation<Blob, AuditQuery & { scope: "page" | "matching" }>({
      query: (body) => ({
        url: "/admin-audit/export", method: "POST", body,
        responseHandler: (response: Response) => response.ok ? response.blob() : response.json(),
      }),
    }),
  }),
});

export const { useGetAdminAuditQuery, useGetAdminAuditEventQuery, useExportAdminAuditMutation } = adminAuditApi;
