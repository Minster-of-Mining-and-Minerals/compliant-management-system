"use client";

import { useTranslations } from "next-intl";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function MyFormsErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("MyForms.error");

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border border-red-200 bg-white p-6 dark:border-red-900/50 dark:bg-card"
    >
      <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
        <AlertTriangle aria-hidden className="h-5 w-5" />
        <h2 className="text-base font-semibold">{t("title")}</h2>
      </div>
      <p className="text-sm text-slate-600 dark:text-muted-foreground">{t("description")}</p>
      <Button type="button" variant="outline" onClick={onRetry} className="h-9 text-xs">
        {t("retry")}
      </Button>
    </div>
  );
}
