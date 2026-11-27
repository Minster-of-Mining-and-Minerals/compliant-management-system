"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function SectionCard({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-5 dark:border-border dark:bg-card",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function TabHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white sm:text-xl">
          {title}
        </h2>
        {description && (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  subtext,
  icon: Icon,
  highlight = false,
}: {
  label: string;
  value: string | number;
  subtext?: string;
  icon: LucideIcon;
  highlight?: boolean;
}) {
  return (
    <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 dark:border-border dark:bg-card">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 shrink-0 text-slate-400 dark:text-muted-foreground" aria-hidden />
      </div>
      <div className="mt-2.5">
        <p
          className={cn(
            "text-2xl font-semibold tracking-tight tabular-nums sm:text-[28px] sm:leading-tight",
            highlight ? "text-primary" : "text-slate-900 dark:text-white",
          )}
        >
          {value}
        </p>
        {subtext && (
          <p className="mt-1 text-xs text-slate-500 dark:text-muted-foreground">{subtext}</p>
        )}
      </div>
    </div>
  );
}

export type SemanticTone = "success" | "neutral" | "warning" | "info" | "danger";

const TONE_CLASSES: Record<SemanticTone, { badge: string; dot: string }> = {
  success: {
    badge: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30",
    dot: "bg-emerald-500",
  },
  neutral: {
    badge: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-500/15 dark:bg-muted dark:text-muted-foreground dark:ring-input",
    dot: "dark:bg-accent bg-slate-400",
  },
  warning: {
    badge: "bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30",
    dot: "bg-amber-500",
  },
  info: {
    badge: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-500/30",
    dot: "bg-sky-500",
  },
  danger: {
    badge: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/20 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-500/30",
    dot: "bg-red-500",
  },
};

export function StatusIndicator({
  label,
  tone = "neutral",
  icon: Icon,
  showDot = true,
}: {
  label: string;
  tone?: SemanticTone;
  icon?: LucideIcon;
  showDot?: boolean;
}) {
  const styles = TONE_CLASSES[tone];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium",
        styles.badge,
      )}
    >
      {Icon ? (
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
      ) : showDot ? (
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", styles.dot)} aria-hidden />
      ) : null}
      <span>{label}</span>
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center dark:border-input dark:bg-card">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-500 dark:bg-muted dark:text-muted-foreground">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
        {title}
      </h3>
      {description && (
        <p className="mt-1 max-w-md text-xs text-slate-500 dark:text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50/50 p-4 text-sm text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-200 sm:flex-row sm:items-center"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" aria-hidden />
        <span className="text-xs font-medium">{message}</span>
      </div>
      {onRetry && (
        <Button
          type="button"
          variant="outline"
          onClick={onRetry}
          className="dark:hover:bg-red-950/60 h-8 shrink-0 border-red-200 bg-white px-3 text-xs text-red-700 hover:bg-red-50 dark:border-red-900 dark:bg-card dark:text-red-300"
        >
          <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
          {retryLabel || "Retry"}
        </Button>
      )}
    </div>
  );
}

export function TabLoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <div className="h-14 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card"
          />
        ))}
      </div>
      <div className="h-56 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
    </div>
  );
}
