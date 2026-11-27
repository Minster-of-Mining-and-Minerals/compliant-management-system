"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGetSurveyDefinitionQuery } from "@/redux/api/surveyApi";
import DynamicFormRenderer from "../DynamicFormRenderer";

export default function PreviewFormDialog({
  surveyId,
  onClose,
}: {
  surveyId: string | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useGetSurveyDefinitionQuery(surveyId ?? "", {
    skip: !surveyId,
  });
  const [locale, setLocale] = useState<"en" | "am">("en");

  return (
    <Dialog open={Boolean(surveyId)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <DialogTitle>{data?.title ?? "Preview"}</DialogTitle>
            <div className="dark:border-border flex gap-1 rounded-md border border-slate-200 p-0.5">
              {(["en", "am"] as const).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded px-2 py-0.5 text-xs font-semibold uppercase ${
                    locale === loc ? "bg-primary text-primary-foreground" : "dark:text-muted-foreground text-slate-600"
                  }`}
                >
                  {loc}
                </button>
              ))}
            </div>
          </div>
        </DialogHeader>

        {isLoading || !data?.definition ? (
          <div className="dark:bg-muted h-48 animate-pulse rounded-xl bg-slate-100" />
        ) : (
          <DynamicFormRenderer
            definition={data.definition}
            locale={locale}
            isPreview
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
