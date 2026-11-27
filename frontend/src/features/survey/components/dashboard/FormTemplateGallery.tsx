"use client";

import { useState } from "react";
import { ClipboardList, FileText, Search, ShieldAlert, Wrench } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { FORM_TEMPLATES, type FormTemplate } from "../../templates/formTemplates";

const TEMPLATE_ICON: Record<string, typeof FileText> = {
  blank: FileText,
  mining_inspection: Wrench,
  incident_report: ShieldAlert,
  service_request: ClipboardList,
};

export default function FormTemplateGallery({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (tpl: FormTemplate) => void;
}) {
  const [search, setSearch] = useState("");
  const [audienceFilter, setAudienceFilter] = useState<"all" | "external" | "internal">("all");

  const filtered = FORM_TEMPLATES.filter((t) => {
    const matchesSearch =
      !search.trim() ||
      t.name.toLowerCase().includes(search.toLowerCase()) ||
      t.description.toLowerCase().includes(search.toLowerCase());
    const matchesAudience = audienceFilter === "all" || t.audience === audienceFilter;
    return matchesSearch && matchesAudience;
  });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="dark:text-muted-foreground absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates..."
            className="h-9 pl-9 text-xs"
          />
        </div>
        <div className="flex gap-1">
          {(["all", "external", "internal"] as const).map((aud) => (
            <button
              key={aud}
              type="button"
              onClick={() => setAudienceFilter(aud)}
              className={cn(
                "rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors",
                audienceFilter === aud
                  ? "bg-primary/10 text-primary"
                  : "dark:text-muted-foreground dark:hover:bg-accent text-slate-600 hover:bg-slate-100",
              )}
            >
              {aud === "all" ? "All" : aud === "external" ? "Public" : "Staff"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {filtered.map((tpl) => {
          const Icon = TEMPLATE_ICON[tpl.id] ?? FileText;
          const isSelected = selectedId === tpl.id;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelect(tpl)}
              className={cn(
                "flex items-start gap-3 rounded-xl border p-4 text-left transition-all",
                isSelected
                  ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                  : "dark:hover:border-border border-slate-200 bg-white hover:border-slate-300 dark:border-border dark:bg-card",
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {tpl.name}
                  </span>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-muted dark:text-muted-foreground">
                    {tpl.audience === "external" ? "Public" : "Staff"}
                  </span>
                </div>
                <p className="dark:text-muted-foreground mt-1 text-xs leading-relaxed text-slate-500">
                  {tpl.description}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
