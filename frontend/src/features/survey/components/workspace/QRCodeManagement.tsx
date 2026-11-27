"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Copy, MoreHorizontal, Printer, QrCode } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field, focusFirstInvalid } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  useCreateSurveyQrCodeMutation,
  useListSurveyQrCodesQuery,
  useUpdateSurveyQrCodeMutation,
} from "@/redux/api/surveyApi";
import type { SurveyListItem } from "@/redux/types/survey";
import { useDepartmentOptions } from "../../useDepartmentOptions";
import { EmptyState, SectionCard, StatusIndicator } from "./shared";

export default function QRCodeManagement({ survey }: { survey: SurveyListItem }) {
  const tWork = useTranslations("SurveyAdmin.workspace");
  const { data: codes = [], isLoading } = useListSurveyQrCodesQuery(survey.survey_id);
  const { options: departmentOptions } = useDepartmentOptions();
  const [createQr, { isLoading: creating }] = useCreateSurveyQrCodeMutation();
  const [updateQr] = useUpdateSurveyQrCodeMutation();
  const [departmentId, setDepartmentId] = useState("");
  const [error, setError] = useState<string | undefined>();

  const surveyLink = (code: string) =>
    survey.code === "external_satisfaction"
      ? `${window.location.origin}/am/survey?qr=${code}`
      : `${window.location.origin}/am/survey?code=${encodeURIComponent(survey.code)}&qr=${code}`;

  const addCode = async () => {
    if (!departmentId) {
      setError(tWork("chooseDepartmentError"));
      focusFirstInvalid();
      return;
    }
    try {
      await createQr({ surveyId: survey.survey_id, sector_node_id: departmentId }).unwrap();
      toast.success(tWork("qrCreatedSuccess"));
      setDepartmentId("");
    } catch (err) {
      toast.error((err as { data?: { message?: string } })?.data?.message || tWork("qrCreateError"));
    }
  };

  return (
    <SectionCard className="flex flex-col gap-4">
      <div>
        <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
          {tWork("qrPostersTitle")}
        </h3>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
          {tWork("qrPostersDesc")}
        </p>
      </div>

      {/* Create QR Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Select
          value={departmentId}
          onValueChange={(v) => {
            setDepartmentId(v);
            setError(undefined);
          }}
        >
          <Field label={tWork("departmentLabel")} error={error} className="flex-1">
            <SelectTrigger className="h-10 w-full text-xs">
              <SelectValue placeholder={tWork("selectDepartmentPlaceholder")} />
            </SelectTrigger>
          </Field>
          <SelectContent className="max-h-72">
            {departmentOptions.map((o) => (
              <SelectItem key={o.id} value={o.id}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          onClick={addCode}
          disabled={creating}
          className="h-10 shrink-0 bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
        >
          <QrCode aria-hidden className="mr-1.5 h-4 w-4" />
          {creating ? "..." : tWork("createQrBtn")}
        </Button>
      </div>

      {isLoading ? (
        <div className="h-28 animate-pulse rounded-lg bg-slate-100 dark:bg-muted" aria-hidden />
      ) : codes.length === 0 ? (
        <EmptyState
          icon={QrCode}
          title={tWork("noQrCodesTitle")}
          description={tWork("noQrCodesDesc")}
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-border">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-left text-xs font-medium text-slate-600 dark:border-border dark:bg-muted/50 dark:text-muted-foreground">
                  <th className="px-4 py-2.5">{tWork("colQrCode")}</th>
                  <th className="px-4 py-2.5">{tWork("departmentLabel")}</th>
                  <th className="px-4 py-2.5">{tWork("colStatus")}</th>
                  <th className="px-4 py-2.5 text-right">{tWork("colActions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-border">
                {codes.map((qr) => (
                  <tr
                    key={qr.qr_code_id}
                    className="h-13 transition-colors hover:bg-slate-50/70 dark:hover:bg-muted/40"
                  >
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-700 dark:text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <QrCode className="dark:text-muted-foreground h-3.5 w-3.5 text-slate-400" aria-hidden />
                        {qr.code}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs font-medium text-slate-900 dark:text-white">
                      {qr.department?.name ?? tWork("unknownDepartment")}
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusIndicator
                        label={qr.is_active ? tWork("qrActive") : tWork("qrInactive")}
                        tone={qr.is_active ? "success" : "neutral"}
                      />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {qr.is_active && (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(surveyLink(qr.code));
                                  toast.success(tWork("linkCopied"));
                                } catch {
                                  toast.error(tWork("linkCopyError"));
                                }
                              }}
                              className="h-8 px-2.5 text-xs"
                            >
                              <Copy className="mr-1 h-3 w-3" aria-hidden />
                              {tWork("copyShortBtn")}
                            </Button>
                            <Link
                              href={`/survey-admin/poster/${survey.survey_id}/${qr.qr_code_id}`}
                              className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
                            >
                              <Printer className="h-3 w-3" aria-hidden />
                              {tWork("posterBtn")}
                            </Link>
                          </>
                        )}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-8 w-8 p-0"
                              aria-label={tWork("qrActions")}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() =>
                                updateQr({
                                  surveyId: survey.survey_id,
                                  qrCodeId: qr.qr_code_id,
                                  is_active: !qr.is_active,
                                })
                              }
                              className="text-xs"
                            >
                              {qr.is_active ? tWork("deactivateBtn") : tWork("activateBtn")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
