"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ArrowRight, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { usePermissions } from "@/hooks/usePermissions";
import type { PermissionKey } from "@/lib/permissions";
import { useGetAdminAuditQuery, type AuditEvent, type AuditTargetType } from "@/redux/api/adminAuditApi";
import { AuditEventDrawer } from "./AuditEventDrawer";
import { AuditEventIcon, AuditStatus, AuditTime, useAuditLabels } from "./AuditEventPresentation";
import { isAuditId } from "./AuditFilters";

const resourcePermissions: Partial<Record<AuditTargetType, PermissionKey[]>> = {
  user: ["USERS:READ"], role: ["ROLES:READ"], permission: ["PERMISSIONS:READ"],
  form: ["SURVEY:MANAGE", "SURVEY:VIEW_RESULTS"], round: ["SURVEY:VIEW_RESULTS"], department: ["SECTOR:READ"],
};

export function ResourceActivityHistory({ type, id }: { type: AuditTargetType; id: string }) {
  const t = useTranslations("AdminAudit");
  const { actionLabel } = useAuditLabels();
  const { can, canAny } = usePermissions();
  const allowed = can("AUDIT_LOG:READ") && canAny(resourcePermissions[type] ?? []) && isAuditId(id);
  const target = type === "user" ? { user: id } : { targetType: type, targetId: id };
  const { currentData, isFetching, isError, refetch } = useGetAdminAuditQuery({ ...target, pageSize: "10" }, {
    skip: !allowed,
    refetchOnMountOrArgChange: true,
  });
  const [selected, setSelected] = useState<AuditEvent | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  if (!allowed) return null;
  const events = currentData?.data.slice(0, 5) ?? [];

  return (
    <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold"><History className="size-4 text-muted-foreground" aria-hidden />{t("activityTitle")}</h2>
        <Button asChild variant="outline" size="sm">
          <Link href={{ pathname: "/users/audit-log", query: target }}>
            {t("viewAllEvents")} <ArrowRight aria-hidden />
          </Link>
        </Button>
      </div>
      {isError ? <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
        {t("error")} <Button size="sm" variant="outline" onClick={() => refetch()}>{t("retry")}</Button>
      </div> : isFetching && !currentData ? (
        <div aria-busy="true" className="space-y-3"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>
      ) : !events.length ? <p role="status" className="text-sm text-muted-foreground">{t("activityEmpty")}</p> : (
        <ol className="relative space-y-0 before:absolute before:bottom-5 before:left-[17px] before:top-5 before:w-px before:bg-border">
          {events.map((event) => {
            const details = event.details;
            const summary = [
              ...(details.changes ?? []).map(({ field }) => t.has(`fields.${field}`) ? t(`fields.${field}`) : field),
              ...(details.added?.length ? [t("added", { names: details.added.join(", ") })] : []),
              ...(details.removed?.length ? [t("removed", { names: details.removed.join(", ") })] : []),
              ...(details.previous_name ? [t("renamed", { name: details.previous_name })] : []),
              ...(details.description_changed ? [t("descriptionChanged")] : []),
            ];
            return <li key={event.event_id} className="relative flex min-w-0 items-start gap-3 py-2.5">
              <AuditEventIcon event={event} />
              <button type="button" onClick={(e) => { trigger.current = e.currentTarget; setSelected(event); }}
                className="min-w-0 flex-1 rounded-md text-left focus-visible:outline-2 focus-visible:outline-ring">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                  {actionLabel(event.action)} <AuditStatus status={event.status} />
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {event.actor_name} · <AuditTime value={event.created_at} />
                  {type === "user" && <> · {t(event.actor_id === id ? "byUser" : "onUser")}</>}
                </span>
                {!!summary.length && <span className="mt-1 block truncate text-xs text-muted-foreground">{summary.join(" · ")}</span>}
              </button>
            </li>;
          })}
        </ol>
      )}
      <AuditEventDrawer events={events} selected={selected} select={setSelected} trigger={trigger} />
    </section>
  );
}
