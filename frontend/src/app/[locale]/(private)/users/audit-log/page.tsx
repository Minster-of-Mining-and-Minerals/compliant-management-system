"use client";

import { Suspense } from "react";
import { PermissionGuard } from "@/components/auth/PermissionGuard";
import { AuditLogsPage } from "@/features/audit/AuditLogsPage";
import { Skeleton } from "@/components/ui/skeleton";
import type { PermissionKey } from "@/lib/permissions";

const auditPermission: PermissionKey[] = ["AUDIT_LOG:READ"];

export default function Page() {
  return (
    <PermissionGuard allPermissions={auditPermission}>
      <Suspense fallback={<Skeleton className="h-44 w-full rounded-xl" />}>
        <AuditLogsPage />
      </Suspense>
    </PermissionGuard>
  );
}
