"use client";

import { useTranslations } from "next-intl";
import { ClipboardCheck } from "lucide-react";

export default function MyFormsHeader() {
  const t = useTranslations("MyForms");

  return (
    <header className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <ClipboardCheck aria-hidden className="h-5 w-5" />
      </span>
      <div className="flex flex-col gap-0.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
          {t("title")}
        </h1>
        <p className="text-sm text-slate-600 dark:text-muted-foreground">
          {t("description")}
        </p>
      </div>
    </header>
  );
}
