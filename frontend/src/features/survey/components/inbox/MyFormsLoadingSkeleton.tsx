"use client";

export default function MyFormsLoadingSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-hidden>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
        ))}
      </div>
      <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-200 dark:bg-muted" />
      <div className="h-16 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[1, 2].map((i) => (
          <div key={i} className="h-52 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-border dark:bg-card" />
        ))}
      </div>
    </div>
  );
}
