"use client";

import { useTranslations } from "next-intl";
import { Info, ShieldCheck } from "lucide-react";

export default function FormPrivacyIndicator({
  isAnonymous,
}: {
  isAnonymous: boolean;
}) {
  const t = useTranslations("MyForms.card");

  if (isAnonymous) {
    return (
      <div className="flex items-start gap-2 rounded-lg bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
        <ShieldCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
        <span>{t("anonymousNotice")}</span>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-muted/60 dark:text-muted-foreground">
      <Info aria-hidden className="dark:text-muted-foreground mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
      <span>{t("formPrivacyNotice")}</span>
    </div>
  );
}
