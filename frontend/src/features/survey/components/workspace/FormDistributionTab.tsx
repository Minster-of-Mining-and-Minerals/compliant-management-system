"use client";

import { useTranslations } from "next-intl";
import { Copy, ExternalLink, Globe, Lock } from "lucide-react";
import { toast } from "sonner";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SurveyListItem } from "@/redux/types/survey";
import CollectionStatusBadge from "../dashboard/CollectionStatusBadge";
import { getCollectionStatus } from "../dashboard/formHelpers";
import QRCodeManagement from "./QRCodeManagement";
import { SectionCard, TabHeader } from "./shared";

export default function FormDistributionTab({
  survey,
  canManage,
}: {
  survey: SurveyListItem;
  canManage: boolean;
}) {
  const tWork = useTranslations("SurveyAdmin.workspace");
  const colStatus = getCollectionStatus(survey);
  const isAccepting = colStatus === "accepting";

  if (survey.audience === "internal") {
    return (
      <div className="flex flex-col gap-5">
        <TabHeader
          title={tWork("distribution")}
          description={tWork("internalDistDesc")}
        />
        <SectionCard className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground">
              <Lock className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
                  {tWork("internalDistTitle")}
                </h3>
                <CollectionStatusBadge survey={survey} />
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-muted-foreground">
                {tWork("internalDistHint")}
              </p>
            </div>
          </div>
          <Link
            href="/surveys"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            {tWork("openStaffInbox")}
          </Link>
        </SectionCard>
      </div>
    );
  }

  const path =
    survey.code === "external_satisfaction"
      ? "/en/survey"
      : `/en/survey?code=${encodeURIComponent(survey.code)}`;
  const publicUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${path}`
      : path;

  return (
    <div className="flex flex-col gap-5">
      <TabHeader
        title={tWork("distribution")}
        description={tWork("externalDistDesc")}
      />

      {/* Section 1: Public Web Link */}
      <SectionCard>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" aria-hidden />
            <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white">
              {tWork("publicWebLinkTitle")}
            </h3>
          </div>
          <CollectionStatusBadge survey={survey} />
        </div>

        <p className="mt-1.5 text-xs text-slate-500 dark:text-muted-foreground">
          {isAccepting ? tWork("publicLinkLiveHint") : tWork("publicLinkInactiveHint")}
        </p>

        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            readOnly
            value={publicUrl}
            aria-label={tWork("publicWebLinkTitle")}
            className="h-10 flex-1 bg-slate-50 font-mono text-xs dark:bg-muted/50"
          />
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(publicUrl);
                  toast.success(tWork("linkCopied"));
                } catch {
                  toast.error(tWork("linkCopyError"));
                }
              }}
              className="h-10 px-3 text-xs font-medium"
            >
              <Copy className="mr-1.5 h-3.5 w-3.5" aria-hidden />
              {tWork("copyLinkBtn")}
            </Button>
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              {tWork("openForm")}
            </a>
          </div>
        </div>
      </SectionCard>

      {/* Section 2: QR Posters for Service Desks */}
      {canManage && <QRCodeManagement survey={survey} />}
    </div>
  );
}
