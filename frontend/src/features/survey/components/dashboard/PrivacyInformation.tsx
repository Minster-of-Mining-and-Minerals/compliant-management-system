"use client";

import { ShieldCheck } from "lucide-react";

export default function PrivacyInformation() {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-border dark:bg-card">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 text-primary" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Anonymous survey privacy rules
        </h3>
      </div>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-slate-600 dark:text-muted-foreground">
        <li>Answers are stored without a user ID, and only with the date (no time).</li>
        <li>For staff surveys, a separate participation list records only who answered to prevent duplicates.</li>
      </ul>
    </section>
  );
}
