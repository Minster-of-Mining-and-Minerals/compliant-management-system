"use client";

import { useTranslations } from "next-intl";
import {
  Archive,
  Copy,
  Eye,
  FolderKanban,
  History,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Settings,
  Share2,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { SurveyListItem } from "@/redux/types/survey";
import { getCollectionStatus } from "./formHelpers";

export interface FormActionCallbacks {
  onPreview: (survey: SurveyListItem) => void;
  onDuplicate: (survey: SurveyListItem) => void;
  onNewRound: (survey: SurveyListItem) => void;
  onStartAccepting: (survey: SurveyListItem) => void;
  onStopAccepting: (survey: SurveyListItem) => void;
  onVersionHistory: (survey: SurveyListItem) => void;
  onArchiveToggle: (survey: SurveyListItem) => void;
}

export default function FormActionsMenu({
  survey,
  canManage,
  callbacks,
}: {
  survey: SurveyListItem;
  canManage: boolean;
  callbacks: FormActionCallbacks;
}) {
  const t = useTranslations("SurveyAdmin.actions");
  const tCol = useTranslations("SurveyAdmin.collection");
  const colStatus = getCollectionStatus(survey);
  const isAccepting = colStatus === "accepting" || colStatus === "scheduled";

  return (
    <div className="flex items-center justify-end gap-1.5">
      <Link
        href={`/survey-admin/${survey.survey_id}`}
        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
      >
        <FolderKanban aria-hidden className="h-3.5 w-3.5" />
        {t("details")}
      </Link>

      {canManage && (
        <Link
          href={`/survey-admin/editor/${survey.survey_id}`}
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
        >
          <Pencil aria-hidden className="h-3.5 w-3.5" />
          {t("editForm")}
        </Link>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className="h-8 w-8 p-0" aria-label="More actions">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem asChild>
            <Link href={`/survey-admin/${survey.survey_id}`} className="flex items-center gap-2 text-xs">
              <FolderKanban className="h-3.5 w-3.5" />
              {t("manageForm")}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => callbacks.onPreview(survey)} className="gap-2 text-xs">
            <Eye className="h-3.5 w-3.5" />
            {t("preview")}
          </DropdownMenuItem>
          {canManage && (
            <>
              <DropdownMenuSeparator />
              {isAccepting ? (
                <DropdownMenuItem onClick={() => callbacks.onStopAccepting(survey)} className="dark:text-amber-300 gap-2 text-xs text-amber-700">
                  <PauseCircle className="h-3.5 w-3.5" />
                  {tCol("stopAccepting")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => callbacks.onStartAccepting(survey)} className="dark:text-emerald-300 gap-2 text-xs text-emerald-700">
                  <Radio className="h-3.5 w-3.5" />
                  {tCol("startAccepting")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => callbacks.onNewRound(survey)} className="gap-2 text-xs">
                <Plus className="h-3.5 w-3.5" />
                {t("newRound")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => callbacks.onDuplicate(survey)} className="gap-2 text-xs">
                <Copy className="h-3.5 w-3.5" />
                {t("duplicate")}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/survey-admin/${survey.survey_id}?tab=distribution`} className="flex items-center gap-2 text-xs">
                  <Share2 className="h-3.5 w-3.5" />
                  {t("share")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => callbacks.onVersionHistory(survey)} className="gap-2 text-xs">
                <History className="h-3.5 w-3.5" />
                {t("versionHistory")}
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={`/survey-admin/${survey.survey_id}?tab=settings`} className="flex items-center gap-2 text-xs">
                  <Settings className="h-3.5 w-3.5" />
                  {t("settings")}
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => callbacks.onArchiveToggle(survey)}
                className="dark:text-amber-300 dark:focus:text-amber-300 gap-2 text-xs text-amber-700 focus:text-amber-700"
              >
                {survey.is_active ? <Archive className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
                {survey.is_active ? t("archive") : t("restore")}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
