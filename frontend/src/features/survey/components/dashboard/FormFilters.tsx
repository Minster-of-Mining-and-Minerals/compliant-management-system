"use client";

import { useTranslations } from "next-intl";
import { LayoutGrid, List, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { DerivedFormStatus } from "./formHelpers";

export type StatusTab = "all" | DerivedFormStatus;
export type SortOption = "updated" | "name" | "responses" | "rounds";

interface FormFiltersProps {
  statusTab: StatusTab;
  onStatusTabChange: (tab: StatusTab) => void;
  counts: Record<StatusTab, number>;
  search: string;
  onSearchChange: (v: string) => void;
  audience: string;
  onAudienceChange: (v: string) => void;
  formType: string;
  onFormTypeChange: (v: string) => void;
  dateRange: string;
  onDateRangeChange: (v: string) => void;
  sort: SortOption;
  onSortChange: (v: SortOption) => void;
  view: "table" | "grid";
  onViewChange: (v: "table" | "grid") => void;
}

export default function FormFilters({
  statusTab,
  onStatusTabChange,
  counts,
  search,
  onSearchChange,
  audience,
  onAudienceChange,
  formType,
  onFormTypeChange,
  dateRange,
  onDateRangeChange,
  sort,
  onSortChange,
  view,
  onViewChange,
}: FormFiltersProps) {
  const tTabs = useTranslations("SurveyAdmin.tabs");
  const tFilters = useTranslations("SurveyAdmin.filters");

  const tabs: { id: StatusTab; label: string }[] = [
    { id: "all", label: tTabs("all") },
    { id: "active", label: tTabs("active") },
    { id: "draft", label: tTabs("drafts") },
    { id: "archived", label: tTabs("archived") },
  ];

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-border dark:bg-card">
      {/* Status Tabs + View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3 dark:border-border">
        <div className="flex flex-wrap gap-1">
          {tabs.map((tab) => {
            const active = statusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onStatusTabChange(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  active
                    ? "bg-primary/10 text-primary"
                    : "dark:hover:text-foreground text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-muted-foreground dark:hover:bg-muted",
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px]",
                    active ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-600 dark:bg-muted dark:text-muted-foreground",
                  )}
                >
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center rounded-lg border border-slate-200 p-0.5 dark:border-input">
          <button
            type="button"
            onClick={() => onViewChange("table")}
            aria-label={tFilters("tableView")}
            className={cn(
              "rounded-md p-1.5 transition-colors",
              view === "table"
                ? "bg-slate-100 text-slate-900 dark:bg-muted dark:text-white"
                : "dark:text-muted-foreground dark:hover:text-foreground text-slate-500 hover:text-slate-700",
            )}
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onViewChange("grid")}
            aria-label={tFilters("gridView")}
            className={cn(
              "rounded-md p-1.5 transition-colors",
              view === "grid"
                ? "bg-slate-100 text-slate-900 dark:bg-muted dark:text-white"
                : "dark:text-muted-foreground dark:hover:text-foreground text-slate-500 hover:text-slate-700",
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Search + Filters + Sort */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="dark:text-muted-foreground absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={tFilters("searchPlaceholder")}
            className="h-10 pl-9 text-sm"
          />
        </div>

        <div className="md:col-span-2">
          <Select value={audience} onValueChange={onAudienceChange}>
            <SelectTrigger className="h-10 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tFilters("audienceAll")}</SelectItem>
              <SelectItem value="external">{tFilters("audienceExternal")}</SelectItem>
              <SelectItem value="internal">{tFilters("audienceInternal")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select value={formType} onValueChange={onFormTypeChange}>
            <SelectTrigger className="h-10 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tFilters("typeAll")}</SelectItem>
              <SelectItem value="survey">{tFilters("typeSurvey")}</SelectItem>
              <SelectItem value="form">{tFilters("typeForm")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select value={dateRange} onValueChange={onDateRangeChange}>
            <SelectTrigger className="h-10 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{tFilters("dateAll")}</SelectItem>
              <SelectItem value="7d">{tFilters("date7d")}</SelectItem>
              <SelectItem value="30d">{tFilters("date30d")}</SelectItem>
              <SelectItem value="90d">{tFilters("date90d")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <Select value={sort} onValueChange={(v) => onSortChange(v as SortOption)}>
            <SelectTrigger className="h-10 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="updated">{tFilters("sortUpdated")}</SelectItem>
              <SelectItem value="name">{tFilters("sortName")}</SelectItem>
              <SelectItem value="responses">{tFilters("sortResponses")}</SelectItem>
              <SelectItem value="rounds">{tFilters("sortRounds")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  );
}
