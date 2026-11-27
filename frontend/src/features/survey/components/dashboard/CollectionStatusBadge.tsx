"use client";

import { useTranslations } from "next-intl";
import { Archive, CalendarClock, FileEdit, PauseCircle, Radio } from "lucide-react";
import type { SurveyListItem } from "@/redux/types/survey";
import { getCollectionStatus, type CollectionStatus } from "./formHelpers";

const STYLE: Record<CollectionStatus, { key: string; className: string; icon: typeof Radio }> = {
  accepting: {
    key: "accepting",
    className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300",
    icon: Radio,
  },
  scheduled: {
    key: "scheduled",
    className: "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300",
    icon: CalendarClock,
  },
  not_accepting: {
    key: "notAccepting",
    className: "bg-slate-100 text-slate-700 dark:bg-muted dark:text-muted-foreground",
    icon: PauseCircle,
  },
  not_published: {
    key: "notPublished",
    className: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    icon: FileEdit,
  },
  archived: {
    key: "archived",
    className: "bg-slate-100 text-slate-500 dark:bg-muted dark:text-muted-foreground",
    icon: Archive,
  },
};

export default function CollectionStatusBadge({ survey }: { survey: SurveyListItem }) {
  const t = useTranslations("SurveyAdmin.collection");
  const status = getCollectionStatus(survey);
  const cfg = STYLE[status];
  const Icon = cfg.icon;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.className}`}>
      <Icon aria-hidden className="h-3 w-3" />
      {t(cfg.key)}
    </span>
  );
}
