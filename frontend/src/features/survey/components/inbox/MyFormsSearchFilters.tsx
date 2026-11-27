"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Search, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type InboxSort = "deadline" | "newest" | "alpha";

interface MyFormsSearchFiltersProps {
  search: string;
  onSearchChange: (v: string) => void;
  formType: string;
  onFormTypeChange: (v: string) => void;
  deadlineFilter: string;
  onDeadlineFilterChange: (v: string) => void;
  sort: InboxSort;
  onSortChange: (v: InboxSort) => void;
}

export default function MyFormsSearchFilters({
  search,
  onSearchChange,
  formType,
  onFormTypeChange,
  deadlineFilter,
  onDeadlineFilterChange,
  sort,
  onSortChange,
}: MyFormsSearchFiltersProps) {
  const t = useTranslations("MyForms.filters");
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-border dark:bg-card">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="dark:text-muted-foreground absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-10 pl-9 text-sm"
          />
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => setMobileOpen((o) => !o)}
          className="h-10 gap-1.5 text-xs md:hidden"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {t("toggleFilters")}
        </Button>
      </div>

      <div className={`${mobileOpen ? "grid" : "hidden"} grid-cols-1 gap-2.5 sm:grid-cols-3 md:grid`}>
        <Select value={formType} onValueChange={onFormTypeChange}>
          <SelectTrigger className="h-10 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("typeAll")}</SelectItem>
            <SelectItem value="survey">{t("typeSurvey")}</SelectItem>
            <SelectItem value="form">{t("typeForm")}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={deadlineFilter} onValueChange={onDeadlineFilterChange}>
          <SelectTrigger className="h-10 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("deadlineAll")}</SelectItem>
            <SelectItem value="soon">{t("deadlineSoon")}</SelectItem>
            <SelectItem value="dated">{t("deadlineWithDate")}</SelectItem>
          </SelectContent>
        </Select>

        <Select value={sort} onValueChange={(v) => onSortChange(v as InboxSort)}>
          <SelectTrigger className="h-10 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="deadline">{t("sortDeadline")}</SelectItem>
            <SelectItem value="newest">{t("sortNewest")}</SelectItem>
            <SelectItem value="alpha">{t("sortAlpha")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}
