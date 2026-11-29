"use client";

import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import { useExportAdminAuditMutation, type AuditFilters, type AuditListResult, type AuditQuery } from "@/redux/api/adminAuditApi";
import { filterLabels, useAuditFilterValue } from "./AuditFilters";

export function AuditExportDialog({
  query, filters, result, onExport,
}: { query: AuditQuery; filters: AuditFilters; result?: AuditListResult; onExport: () => void }) {
  const t = useTranslations("AdminAudit");
  const format = useFormatter();
  const valueLabel = useAuditFilterValue();
  const [scope, setScope] = useState<"page" | "matching" | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [download, { isLoading }] = useExportAdminAuditMutation();
  const estimatedCount = scope === "page" ? result?.data.length : result?.metrics.total;
  const limitExceeded = scope === "matching" && !!result && result.metrics.total > result.exportLimit;
  const applied = Object.entries(filters).filter((entry): entry is [keyof AuditFilters, string] => Boolean(entry[1]));

  async function exportCsv() {
    if (!scope || isLoading || limitExceeded) return;
    setFailure(null);
    try {
      const blob = await download({ ...query, scope }).unwrap();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "audit-logs.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(t("exportReady"));
      setScope(null);
      onExport();
    } catch (error) {
      const err = error as { data?: { code?: string } };
      setFailure(err.data?.code === "AUDIT_EXPORT_LIMIT" ? t("exportLimit", { count: result?.exportLimit ?? 0 }) : t("exportError"));
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={!result || isLoading}>
            <Download aria-hidden /> {t("export")} <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {(["page", "matching"] as const).map((value) => (
            <DropdownMenuItem key={value} onSelect={() => { setFailure(null); setScope(value); }}>
              {t(`scopes.${value}`)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={!!scope} onOpenChange={(open) => { if (!open && !isLoading) setScope(null); }}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{t("exportTitle")}</DialogTitle>
            <DialogDescription>{t("exportDescription")}</DialogDescription>
          </DialogHeader>
          <dl className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
            <div><dt className="text-muted-foreground">{t("exportScope")}</dt><dd>{scope && t(`scopes.${scope}`)}</dd></div>
            <div><dt className="text-muted-foreground">{t("format")}</dt><dd>CSV</dd></div>
            <div><dt className="text-muted-foreground">{t("dateRange")}</dt><dd>{t("range", { from: filters.from ?? t("anyDate"), through: filters.through ?? t("anyDate") })}</dd></div>
            <div><dt className="text-muted-foreground">{t("estimated")}</dt><dd>{estimatedCount === undefined ? t("unknown") : format.number(estimatedCount)}</dd></div>
            <div className="col-span-2 min-w-0">
              <dt className="text-muted-foreground">{t("filters")}</dt>
              <dd className="break-words">{applied.length ? applied.map(([field, value]) => `${t(filterLabels[field])} · ${valueLabel(field, value)}`).join(" / ") : t("none")}</dd>
            </div>
          </dl>
          {(failure || limitExceeded) && <p role="alert" className="text-sm text-destructive">
            {failure ?? t("exportLimit", { count: result?.exportLimit ?? 0 })}
          </p>}
          <DialogFooter>
            <Button variant="outline" type="button" disabled={isLoading} onClick={() => setScope(null)}>{t("cancel")}</Button>
            <Button type="button" onClick={exportCsv} disabled={isLoading || limitExceeded}>
              <Download aria-hidden /> {t(isLoading ? "exporting" : "downloadCsv")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
