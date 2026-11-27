"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Calendar, Layers, MessageSquareText, Pencil, Radio, RotateCcw } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { useToggleArchiveSurveyMutation } from "@/redux/api/surveyApi";
import { formatDate } from "@/utils/date";
import type { SurveyListItem } from "@/redux/types/survey";
import { cn } from "@/lib/utils";
import CollectionStatusBadge from "../dashboard/CollectionStatusBadge";
import { StartAcceptingDialog, StopAcceptingDialog } from "../dashboard/AcceptResponsesDialogs";
import { getCollectionStatus, getOpenRound } from "../dashboard/formHelpers";

export default function AcceptResponsesCard({
  survey,
  canManage,
}: {
  survey: SurveyListItem;
  canManage: boolean;
}) {
  const t = useTranslations("SurveyAdmin.collection");
  const tWork = useTranslations("SurveyAdmin.workspace");
  const [toggleArchive, { isLoading: restoring }] = useToggleArchiveSurveyMutation();
  const [startOpen, setStartOpen] = useState(false);
  const [stopOpen, setStopOpen] = useState(false);

  const status = getCollectionStatus(survey);
  const isAccepting = status === "accepting" || status === "scheduled";
  const openRound = getOpenRound(survey);
  const isContinuous = survey.collection_mode === "continuous";

  const handleRestore = async () => {
    try {
      await toggleArchive({ surveyId: survey.survey_id, is_active: true }).unwrap();
      toast.success(tWork("restoredSuccess"));
    } catch {
      toast.error(tWork("restoredError"));
    }
  };

  return (
    <>
      <section className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-border dark:bg-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-muted-foreground">
              {t("acceptResponses")}
            </span>
            <CollectionStatusBadge survey={survey} />
          </div>

          {canManage && (
            <div className="shrink-0">
              {status === "archived" ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleRestore}
                  disabled={restoring}
                  className="h-9 text-xs font-medium"
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" aria-hidden />
                  {restoring ? "..." : tWork("restoreForm")}
                </Button>
              ) : status === "not_published" ? (
                <Link
                  href={`/survey-admin/editor/${survey.survey_id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-input dark:bg-card dark:text-foreground dark:hover:bg-muted"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden />
                  {tWork("publishFirst")}
                </Link>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAccepting}
                  aria-label={t("acceptResponses")}
                  onClick={() => (isAccepting ? setStopOpen(true) : setStartOpen(true))}
                  className="inline-flex h-9 items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary dark:border-input dark:bg-muted/60 dark:text-foreground dark:hover:bg-muted"
                >
                  <span
                    aria-hidden
                    className={cn(
                      "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors",
                      isAccepting ? "bg-emerald-600" : "bg-slate-300 dark:bg-input",
                    )}
                  >
                    <span
                      className={cn(
                        "dark:bg-card inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform",
                        isAccepting ? "translate-x-3.5" : "translate-x-0.5",
                      )}
                    />
                  </span>
                  <span>{isAccepting ? t("stopAccepting") : t("startAccepting")}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Compact Responsive Metadata Grid */}
        <div className="mt-3 border-t border-slate-100 pt-3 dark:border-border">
          {openRound ? (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:flex sm:flex-wrap sm:items-center">
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-muted-foreground">
                <Layers className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                <dt className="sr-only">{tWork("collectionModeLabel")}</dt>
                <dd>{isContinuous ? t("continuous") : t("roundBased")}</dd>
              </div>

              {!isContinuous && (
                <div className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-foreground">
                  <Radio className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <dt className="sr-only">{tWork("activeRoundLabel")}</dt>
                  <dd className="truncate">{openRound.name}</dd>
                </div>
              )}

              <div className="flex items-center gap-1.5 text-slate-600 dark:text-muted-foreground">
                <MessageSquareText className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                <dt className="sr-only">{tWork("responses")}</dt>
                <dd className="tabular-nums">
                  {tWork("responsesCount", { count: openRound.responses.toLocaleString() })}
                </dd>
              </div>

              {openRound.opens_at && (
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-muted-foreground">
                  <Calendar className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <dt className="text-slate-500 dark:text-muted-foreground">{tWork("opensLabel")}</dt>
                  <dd className="tabular-nums">{formatDate(openRound.opens_at)}</dd>
                </div>
              )}

              {openRound.closes_at && (
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-muted-foreground">
                  <Calendar className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                  <dt className="text-slate-500 dark:text-muted-foreground">{tWork("closesLabel")}</dt>
                  <dd className="tabular-nums">{formatDate(openRound.closes_at)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="dark:text-muted-foreground h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden />
                {isContinuous ? t("continuous") : t("roundBased")}
              </span>
              <span>
                {status === "archived"
                  ? tWork("archivedHint")
                  : status === "not_published"
                    ? tWork("notPublishedHint")
                    : tWork("noOpenRoundHint")}
              </span>
            </div>
          )}
        </div>
      </section>

      <StartAcceptingDialog survey={startOpen ? survey : null} onClose={() => setStartOpen(false)} />
      <StopAcceptingDialog survey={stopOpen ? survey : null} onClose={() => setStopOpen(false)} />
    </>
  );
}
