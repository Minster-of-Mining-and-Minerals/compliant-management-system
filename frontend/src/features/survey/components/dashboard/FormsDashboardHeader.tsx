"use client";

import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function FormsDashboardHeader({
  canManage,
  onCreateClick,
}: {
  canManage: boolean;
  onCreateClick: () => void;
}) {
  const t = useTranslations("SurveyAdmin");

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t("title")}
        </h1>
        <p className="text-sm text-slate-600 dark:text-muted-foreground">
          {t("description")}
        </p>
      </div>
      {canManage && (
        <Button
          type="button"
          onClick={onCreateClick}
          className="h-10 self-start bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 sm:self-center"
        >
          <Plus aria-hidden className="mr-1.5 h-4 w-4" />
          {t("createForm")}
        </Button>
      )}
    </div>
  );
}
